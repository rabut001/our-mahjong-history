# 030 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 メンバーの出入りと操作ログ

- [x] 操作ログの列と、麻雀グループが消えた記録。退会の順番（`20270102010000_activity_log_details.sql`）
- [x] 最後の 1 人の判定を順番に処理する（`20270102020000_lock_community_on_leave.sql`）
- [x] 除名で招待コードを無効にする（`20270102030000_revoke_invite_on_removal.sql`）
- [x] 除名の確認ダイアログ
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 2 変えられる列と親の関係

足す migration（古いアプリでも動く）:

- [x] 列ごとの権限（`20270102040000_column_privileges.sql`）
- [x] アイコンの URL の形（`20270102050000_avatar_url_https.sql`）
- [x] 参加者を足す人の所属を先に見る（`20270102060000_participant_actor_first.sql`）
- [x] `get_own_profile` と `issue_invite_code`（`20270102070000_own_profile_and_issue_invite.sql`）

アプリ:

- [x] 自分のプロフィールを `get_own_profile` で読む
- [x] 招待コードを `issue_invite_code` で発行する

外す migration（新しいアプリが出た後）:

- [x] `profiles` の読める列と、招待コードの直接の INSERT（`20270102080000_narrow_profile_and_invite.sql`）

確かめること:

- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`
- [x] 足す migration までの DB で、前のアプリと新しいアプリの両方の `e2e`

## 3 試合とルールの値の検査

アプリ（前の DB でも動く）:

- [x] 使わない枠を計算に入れない
- [x] 試合と補正の入力の検査、ルールと開催日の範囲

migration（上のアプリが出た後）:

- [x] 値の範囲（`20270102090000_value_ranges.sql`）
- [x] 試合がそろっていること（`20270102100000_match_commit_check.sql`）

確かめること:

- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`
- [x] 新しいアプリと作業 3 の前の DB、前のアプリと新しい DB の `e2e`

## 反映の前に本番で数える

### 1 回目: アイコンの URL

`20270102050000` は、`https://` で始まらないアイコンの URL が 1 行でもあると反映に失敗する（何も変わらない）。先に SQL Editor で数え、0 であることを見る。0 でなければ、反映せずに行を確かめる。

```sql
select count(*) from public.profiles where avatar_url !~* '^https://';
```

### 3 回目: 値の範囲

`20270102090000` は、範囲の外の行が 1 つでもあると反映に失敗する（何も変わらない）。先に SQL Editor で数え、`out_of_range` が 0 であることを見る。`incomplete_matches`（[そろっていない](../../er.md#試合がそろっていることの決まり)試合）は 0 でなくても反映できる。その試合は、次に編集して保存するときに計算し直される。

```sql
SELECT
  (SELECT count(*) FROM public.match_results r
   WHERE r.score NOT BETWEEN -1000000 AND 1000000
      OR r.points NOT BETWEEN -1200000000 AND 1200000000
      OR EXISTS (
        SELECT 1 FROM unnest(ARRAY[
          r.base_points, r.uma_points, r.tobi_points, r.yakitori_points,
          r.other_points_1, r.other_points_2, r.other_points_3, r.other_points_4, r.other_points_5,
          r.manual_points_1, r.manual_points_2, r.manual_points_3
        ]) AS v WHERE v NOT BETWEEN -100000 AND 100000
      ))
  + (SELECT count(*) FROM public.tournament_point_adjustments a
     WHERE EXISTS (
       SELECT 1 FROM unnest(ARRAY[
         a.adjustment_points_1, a.adjustment_points_2, a.adjustment_points_3, a.adjustment_points_4, a.adjustment_points_5
       ]) AS v WHERE v NOT BETWEEN -100000 AND 100000
     ))
  + (SELECT count(*) FROM (
       SELECT starting_score, return_score, uma_points_1, uma_points_2, rate FROM public.community_rules
       UNION ALL
       SELECT starting_score, return_score, uma_points_1, uma_points_2, rate FROM public.tournament_rules
     ) AS r
     WHERE r.starting_score NOT BETWEEN 0 AND 1000000
        OR r.return_score NOT BETWEEN 0 AND 1000000
        OR r.uma_points_1 NOT BETWEEN -100000 AND 100000
        OR r.uma_points_2 NOT BETWEEN -100000 AND 100000
        OR r.rate NOT BETWEEN 0 AND 1000)
  + (SELECT count(*) FROM public.tournaments t
     WHERE t.held_on NOT BETWEEN DATE '1900-01-01' AND DATE '2100-12-31')
    AS out_of_range,
  (SELECT count(*) FROM public.matches m
   JOIN public.tournament_rules rule ON rule.id = m.tournament_rule_id
   WHERE (SELECT count(*) FROM public.match_results r WHERE r.match_id = m.id) <> rule.player_count
      OR EXISTS (
        SELECT 1 FROM public.match_results r
        WHERE r.match_id = m.id
          AND (
            (rule.player_count = 3 AND r.seat = 'north')
            OR r.rank <> 1 + (
              SELECT count(*) FROM public.match_results o WHERE o.match_id = m.id AND o.score > r.score
            )
            OR (NOT rule.uma_enabled AND r.uma_points <> 0)
            OR (NOT rule.tobi_enabled AND r.tobi_points <> 0)
            OR (NOT rule.yakitori_enabled AND r.yakitori_points <> 0)
            OR (private.nullify_if_blank(rule.other_points_1_name) IS NULL AND r.other_points_1 <> 0)
            OR (private.nullify_if_blank(rule.other_points_2_name) IS NULL AND r.other_points_2 <> 0)
            OR (private.nullify_if_blank(rule.other_points_3_name) IS NULL AND r.other_points_3 <> 0)
            OR (private.nullify_if_blank(rule.other_points_4_name) IS NULL AND r.other_points_4 <> 0)
            OR (private.nullify_if_blank(rule.other_points_5_name) IS NULL AND r.other_points_5 <> 0)
            OR abs(r.points - rule.rate * (
              r.base_points + r.uma_points + r.tobi_points + r.yakitori_points
              + r.other_points_1 + r.other_points_2 + r.other_points_3 + r.other_points_4 + r.other_points_5
              + r.manual_points_1 + r.manual_points_2 + r.manual_points_3
            )) > 0.01
          )
      )) AS incomplete_matches;
```

## 検証用の環境での確認

チェックは、出すときに確かめた記録があるものに付けた。付いていないものは、全部か一部を、まだ確かめ終えていない。

[3 回に分けて出す](README.md#本番への出し方)ので、その順に写して確かめる。

- [ ] 1 回目のアプリで、migration を反映する前に、主な画面が開き、メンバーを外せる
- [ ] 反映の後、メンバーを外すと招待コードが「まだありません」に戻り、古いコードで参加できない
- [x] 反映の後、前からある操作ログの行が残り、`table_name` と `target_user_id` が空
- [x] 足す migration を反映した後、前のアプリのままで、主な画面が開き、招待コードを発行できる
- [x] 2 回目のアプリに替えた後、ログイン、招待コードの発行と再発行ができる
- [x] 外す migration を反映した後、主な画面が開き、招待コードの再発行と、試合の追加・編集、ルールと大会の編集ができる
- [ ] 作業 3 の migration を反映した後、四麻と三麻の試合の追加・編集（ルールの選び直し、同点、マイナスの素点、レート 1 以外を含む）、ポイントの補正、大会の削除ができる
- [x] テスト用のアカウントで退会でき、`auth.users` が消える

## 完了

- [x] この変更の状態を「完了」にする
