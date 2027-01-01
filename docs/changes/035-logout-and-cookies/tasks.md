# 035 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 Cookie と通信

- [x] サーバーから Supabase への通信で、転送を追わない
- [x] Google / LINE のログインの開始を Server Action にする。ブラウザで Supabase のクライアントを使わない
- [ ] Cookie の名前と属性、入れるものを決まりどおりにする。前の名前の Cookie を消す
- [ ] `next build` した形を `https://` で動かし、`Secure` と `__Host-` の付いた Cookie で、ログイン、更新、ログアウトができることを見る
- [ ] `bash scripts/check.sh` の `web`、`db`、`e2e`
