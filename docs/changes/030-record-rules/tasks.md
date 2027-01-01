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

## 反映の前に本番で数える

`20270102050000` は、`https://` で始まらないアイコンの URL が 1 行でもあると反映に失敗する（何も変わらない）。先に SQL Editor で数え、0 であることを見る。0 でなければ、反映せずに行を確かめる。

```sql
select count(*) from public.profiles where avatar_url !~* '^https://';
```

## 検証用の環境での確認

[3 回に分けて出す](README.md#本番への出し方)ので、その順に写して確かめる。

- [ ] 1 回目のアプリで、migration を反映する前に、主な画面が開き、メンバーを外せる
- [ ] 反映の後、メンバーを外すと招待コードが「まだありません」に戻り、古いコードで参加できない
- [ ] 反映の後、前からある操作ログの行が残り、`table_name` と `target_user_id` が空
- [ ] 足す migration を反映した後、前のアプリのままで、主な画面が開き、招待コードを発行できる
- [ ] 2 回目のアプリに替えた後、ログイン、招待コードの発行と再発行ができる
- [ ] 外す migration を反映した後、主な画面が開き、招待コードの再発行と、試合の追加・編集、ルールと大会の編集ができる
- [ ] テスト用のアカウントで退会でき、`auth.users` が消える

## 完了

- [ ] この変更の状態を「完了」にする
