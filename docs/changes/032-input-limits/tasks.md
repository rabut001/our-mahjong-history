# 032 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 文字の長さ

- [x] 画面と Server Action の検査。送信の前に確かめ、入れた文字を残す
- [x] 長い文字の折り返しと、ポイントの補正の名前
- [x] DB の CHECK と、登録のときの名前（`20270102140000_text_lengths.sql`）
- [x] 登録のときに届く情報の大きさ（`20270102170000_user_metadata_size.sql`）。本物の Auth の API でも見る
- [x] 見える文字と空白の並びが、DB とアプリで同じこと。Unicode のすべての符号位置で比べる

## 2 件数と、1 日に残せる記録の数

- [x] 件数の上限（`20270102150000_row_counts.sql`）
- [x] 1 日に残せる記録の数（`20270102160000_daily_writes.sql`）
- [x] DB の文を画面に出す。大会の作成で、先に人数を見る

## 確かめること

- [x] すべての欄を上限まで入れて、375px で主な画面を見る。横にはみ出さない
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`
- [x] 前のアプリと新しい DB、新しいアプリと前の DB の `e2e`

## 反映の前に本番で数える

`20270102140000` は、上限を超える行が 1 つでもあると反映に失敗する（何も変わらない）。先に SQL Editor で数え、`over_limit` が 0 であることを見る。0 でなければ、反映せずに行を確かめる。名前の条件は、migration で作る関数と同じ内容を、関数を使わずに書いたもの。

`max_*` は、件数の上限に近いものが無いかを見るためのもの。超えていても反映はできるが、その親には新しく足せなくなる。

```sql
SELECT
  (SELECT count(*) FROM (
     SELECT display_name AS name FROM public.profiles
     UNION ALL SELECT name FROM public.communities
     UNION ALL SELECT name FROM public.community_rules
     UNION ALL SELECT name FROM public.tournaments
     UNION ALL SELECT name FROM public.tournament_rules
     UNION ALL SELECT guest_display_name FROM public.tournament_participants WHERE guest_display_name IS NOT NULL
   ) AS n
   WHERE char_length(name) > 50
      OR name !~ '[^\u0001-\u0020\u007F-\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u2028-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB\U000E0000-\U000E0FFF]')
  + (SELECT count(*) FROM public.tournament_participants
     WHERE guest_display_name ~ '^[\u0009-\u000D \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]|[\u0009-\u000D \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]$')
  + (SELECT count(*) FROM (
       SELECT unnest(ARRAY[other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name]) AS title
       FROM public.community_rules
       UNION ALL
       SELECT unnest(ARRAY[other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name])
       FROM public.tournament_rules
       UNION ALL
       SELECT unnest(ARRAY[adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title, adjustment_points_4_title, adjustment_points_5_title])
       FROM public.tournaments
       UNION ALL
       SELECT unnest(ARRAY[manual_points_1_title, manual_points_2_title, manual_points_3_title])
       FROM public.matches
     ) AS t WHERE char_length(title) > 50)
  + (SELECT count(*) FROM (
       SELECT comment AS body FROM public.profiles
       UNION ALL SELECT comment FROM public.communities
       UNION ALL SELECT comment FROM public.matches
       UNION ALL SELECT memo FROM public.tournaments
       UNION ALL SELECT notes FROM public.community_rules
       UNION ALL SELECT notes FROM public.tournament_rules
     ) AS b WHERE char_length(body) > 1000)
  + (SELECT count(*) FROM public.profiles WHERE char_length(avatar_url) > 2048)
  + (SELECT count(*) FROM (
       SELECT rate AS v FROM public.community_rules
       UNION ALL SELECT rate FROM public.tournament_rules
       UNION ALL
       SELECT unnest(ARRAY[adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5])
       FROM public.tournament_point_adjustments
       UNION ALL
       SELECT unnest(ARRAY[
         base_points, uma_points, tobi_points, yakitori_points,
         other_points_1, other_points_2, other_points_3, other_points_4, other_points_5,
         manual_points_1, manual_points_2, manual_points_3, points
       ])
       FROM public.match_results
     ) AS d WHERE scale(v) > 50)
    AS over_limit,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.community_memberships GROUP BY user_id) AS c) AS max_joined_100,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.community_memberships GROUP BY community_id) AS c) AS max_members_200,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.community_rules GROUP BY community_id) AS c) AS max_rules_50,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.tournaments GROUP BY community_id) AS c) AS max_tournaments_1000,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.tournament_rules GROUP BY tournament_id) AS c) AS max_tournament_rules_50,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.tournament_participants GROUP BY tournament_id) AS c) AS max_participants_200,
  (SELECT max(n) FROM (SELECT count(*) AS n FROM public.matches GROUP BY tournament_id) AS c) AS max_matches_500,
  (SELECT max(n) FROM (
     SELECT count(*) AS n FROM public.activity_logs GROUP BY actor_user_id, (created_at AT TIME ZONE 'Asia/Tokyo')::date
   ) AS c) AS max_daily_logs_10000;
```

登録のときに届く情報は、別に数える。`*_over_10000` が 0 で、`max_bytes` が 2,000 より小さいことを見る。超える行があっても反映はできる。その人のログインで情報が増えると断られるので、行を確かめて直してから反映する。`max_bytes` が 2,000 以上なら、[上限](../../er.md#登録のときに届く情報の大きさ)の余裕を見直す。

```sql
SELECT
  (SELECT count(*) FROM auth.users WHERE octet_length(raw_user_meta_data::text) > 10000) AS users_over_10000,
  (SELECT count(*) FROM auth.identities WHERE octet_length(identity_data::text) > 10000) AS identities_over_10000,
  greatest(
    (SELECT max(octet_length(raw_user_meta_data::text)) FROM auth.users),
    (SELECT max(octet_length(identity_data::text)) FROM auth.identities)
  ) AS max_bytes;
```

## 検証用の環境での確認

031 の確認の後に行う。

- [x] migration を反映する前に、主な画面が開き、大会・ルール・試合・補正を保存できる
- [x] 上の SQL で `over_limit` が 0
- [x] 反映の後、同じ操作ができる。前からある長いメモ（改行あり）を開いて、そのまま保存できる
- [x] Google と LINE で新しく登録でき、表示名が入る。前からある利用者も、ログアウトの後に Google と LINE でログインできる
- [x] スマホの実機で、絵文字を含む名前を 51 文字入れると、上限の文が出て、入れた文字が残る

## 完了

- [x] この変更の状態を「完了」にする
