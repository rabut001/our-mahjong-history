# 028 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。影響は [README](README.md#このリポジトリへの影響)。

- [ ] [始める時期](README.md#決めること)をユーザーと決める
- [ ] 25 と 26 の変更点を読み直し、README の影響の表を直す
- [ ] `web/package.json` の `engines.node` と `@types/node`、lockfile
- [ ] 開発コンテナを作り直し、`node -v` が 26 になる（`supabase login` は消える。先にユーザーの了承を得る）
- [ ] `bash scripts/check.sh` の `web` / `db` / `e2e` と、`npm run build`
- [ ] 開発サーバで、ログイン前後の主な画面を開き、サーバー側の描画エラーと、新しい非推奨の警告が無い
- [ ] HTTP/2 での Supabase との通信を、検証用の環境で確かめる。無ければ下の「マージ後の確認」で見る
- [ ] この変更の状態を「完了」にする

## マージ後の確認

検証用の環境（[023](../023-staging-environment/)）が無いときだけ行う（[例外](../../development.md#pr-は完了の状態で出す)）。

- [ ] 本番のビルドと関数が Node.js 26 で動いている
- [ ] 本番でログインし、主な画面の表示と、試合の保存ができる。問題があれば、[1 つ前のデプロイに戻す](../../development.md#本番で問題が出たとき)
