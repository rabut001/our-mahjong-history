# 009 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。原因と直し方は [notes.md](notes.md)。

## 0 準備

- [ ] `main` から作業ブランチを切る（例: `fix/auth-form-ssr`）
- [ ] [status.md](../../status.md) の「次のアクション」をこのフォルダへ

## 1 テストケース（実装より前）

- [ ] [e2e-cases.md](../../e2e-cases.md) に「サーバーが返す HTML にフォームが入る」ケースを足す。空いている ID は E-08 / E-09。`/login` と `/signup` を JavaScript なしで取得し、OAuth ボタンの文言（ログインはメールアドレス欄も）があることを見る
- [ ] `web/e2e/auth.spec.ts` に足し、直す前に失敗することを確かめる

## 2 実装

- [ ] [notes.md の推奨案](notes.md#直し方の案推奨) で直す
- [ ] `oauthCallbackUrl` の Vitest（`next` なし、`HOME_PATH`、`next` あり）
- [ ] 描画中に `window` を使う箇所が残っていない

## 3 確認

- [ ] `bash scripts/check.sh web`
- [ ] `bash scripts/check.sh e2e`（先に `supabase start`。ローカル DB にテスト用の行が残る）
- [ ] 本番ビルドで `/login` と `/signup` を開き、サーバーのログに `window is not defined` が出ない
- [ ] Google / LINE でログインでき、`next` の画面へ戻る（自動テストの対象外。ユーザーが確認）

## 4 完了

- [ ] この変更の状態を「完了」にし、[status.md](../../status.md) の「次のアクション」を次の作業へ
- [ ] PR。CI（`db` / `web` / `e2e`）の合格後にマージ
