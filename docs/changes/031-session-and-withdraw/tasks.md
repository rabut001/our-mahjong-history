# 031 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 セッションの確認

- [x] 入口の関数と、それを呼ぶ設定（`20270102110000_check_api_request.sql`）
- [x] `postgrest-smoke.sh` のトークンを、セッションのあるものにする。P-18〜P-28
- [x] `staging-db.sh rebuild` で、先に設定を外す
- [x] 止め方と戻し方を `development.md` に書き、手元の DB で試す
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 2 退会

- [x] `withdraw_account` が `auth.users` まで消す（`20270102120000_withdraw_deletes_auth_user.sql`）
- [x] アプリの退会と、退会の続きを `withdraw_account` だけにする。管理用のクライアントと環境変数を消す

## 検証用の環境での確認

030 の確認の後に行う。

- [ ] migration を反映する前に、次の 4 つがすべて `true` になる。`postgres` が、入口の関数で `auth.sessions` と `auth.users` を読め、退会で `auth.users` を消せることの確認。読むだけなので、本番でも 1 回目の反映の前に見る

  ```sql
  select has_table_privilege('postgres', 'auth.sessions', 'SELECT') as can_read_sessions,
         has_table_privilege('postgres', 'auth.users', 'SELECT') as can_read_users,
         has_table_privilege('postgres', 'auth.users', 'DELETE') as can_delete_users,
         (select rolbypassrls from pg_roles where rolname = 'postgres') as bypass_rls;
  ```

- [ ] `bash scripts/staging-db.sh rebuild` が最後まで通る
- [ ] migration を反映する前にログインしたブラウザで、反映の後も、画面を開いて試合を保存できる
- [ ] メール、Google、LINE のそれぞれでログインし、画面を開いて保存できる
- [ ] ログアウトし、ログインし直せる
- [ ] `select setconfig from pg_db_role_setting where setrole = 'authenticator'::regrole;` に `pgrst.db_pre_request` がある
- [ ] [止め方](../../development.md#データ-api-の入口の関数を止める)の 1 と 2 が SQL Editor で動く。試した後は、`rebuild` と `push` で元に戻す

## 完了

- [ ] この変更の状態を「完了」にする
