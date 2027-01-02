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
- [x] `service_role` から表と関数の権限を外す（`20270102130000_revoke_service_role.sql`）
- [x] 手元で、画面から退会する。`auth.users` が消え、ログインできず、対局の記録は「退会済みユーザ」で残る。Auth だけが残った人が、トップの案内から消して登録し直せる。[本番への出し方](README.md#本番への出し方)の、どの段階のアプリと DB の組み合わせでも退会が終わる
- [x] 手元で、`auth.users` を消せないようにして退会する。「退会できませんでした。」が出て、そのまま使い続けられる
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 検証用の環境での確認

チェックは、出すときに確かめた記録があるものに付けた。付いていないものは、全部か一部を、まだ確かめ終えていない。

030 の確認の後に行う。

- [ ] migration を反映する前に、次の 4 つがすべて `true` になる。`postgres` が、入口の関数で `auth.sessions` と `auth.users` を読め、退会で `auth.users` を消せることの確認。読むだけなので、本番でも 1 回目の反映の前に見る

  ```sql
  select has_table_privilege('postgres', 'auth.sessions', 'SELECT') as can_read_sessions,
         has_table_privilege('postgres', 'auth.users', 'SELECT') as can_read_users,
         has_table_privilege('postgres', 'auth.users', 'DELETE') as can_delete_users,
         (select rolbypassrls from pg_roles where rolname = 'postgres') as bypass_rls;
  ```

- [x] `bash scripts/staging-db.sh rebuild` が最後まで通る
- [x] migration を反映する前にログインしたブラウザで、反映の後も、画面を開いて試合を保存できる
- [x] メール、Google、LINE のそれぞれでログインし、画面を開いて保存できる
- [x] ログアウトし、ログインし直せる
- [x] `select setconfig from pg_db_role_setting where setrole = 'authenticator'::regrole;` に `pgrst.db_pre_request` がある
- [x] [止め方](../../development.md#データ-api-の入口の関数を止める)の 1 と 2 が SQL Editor で動く。試した後は、`rebuild` と `push` で元に戻す
- [x] メール、Google、LINE のそれぞれで登録した人が、画面から退会できる。Dashboard の Authentication から消え、同じ方法で登録し直すと別の人になる
- [x] 前のアプリ（`main`）と、反映した後の DB の組み合わせでも、退会できる

## 管理用の鍵を消す

[出し方](README.md#本番への出し方)の 3 まで終わり、本番で退会を 1 回確かめた後に、ユーザーが行う。検証用、本番の順。

- [x] Vercel の Settings → Environment Variables で、`SUPABASE_SERVICE_ROLE_KEY` を消す。Production と、Preview の `staging` の両方。その後に再デプロイする
- [x] 画面を開き、試合の保存と退会ができることを見る
- [x] Supabase の Dashboard の Settings → API Keys で、secret キーを消す。使っているものはほかに無い。publishable キーは消さない
- [x] 手元の `web/.env.local` から、`SUPABASE_SERVICE_ROLE_KEY` の行を消す

## 完了

- [x] この変更の状態を「完了」にする
