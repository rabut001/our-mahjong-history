# 031 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 セッションの確認

- [x] 入口の関数と、それを呼ぶ設定（`20270102110000_check_api_request.sql`）
- [x] `postgrest-smoke.sh` のトークンを、セッションのあるものにする。P-18〜P-28
- [x] `staging-db.sh rebuild` で、先に設定を外す
- [x] 止め方と戻し方を `development.md` に書き、手元の DB で試す
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 検証用の環境での確認

030 の確認の後に行う。

- [ ] `bash scripts/staging-db.sh rebuild` が最後まで通る
- [ ] migration を反映する前にログインしたブラウザで、反映の後も、画面を開いて試合を保存できる
- [ ] メール、Google、LINE のそれぞれでログインし、画面を開いて保存できる
- [ ] ログアウトし、ログインし直せる
- [ ] `select setconfig from pg_db_role_setting where setrole = 'authenticator'::regrole;` に `pgrst.db_pre_request` がある
- [ ] [止め方](../../development.md#データ-api-の入口の関数を止める)の 1 と 2 が SQL Editor で動く。試した後は、`rebuild` と `push` で元に戻す

## 完了

- [ ] この変更の状態を「完了」にする
