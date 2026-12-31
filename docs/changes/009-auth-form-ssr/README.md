# 009 ログイン・アカウント作成のサーバー描画エラー

状態: **作業中**（修正と自動テストは完了。Google / LINE の実ログインは、デプロイ後に本番で確認する）

## 目的

`/login` と `/signup` をサーバー側で描画すると `ReferenceError: window is not defined` になる。エラーをなくし、最初の HTML にフォームとボタンが入るようにする。

## 正

| 種類 | ファイル |
|------|----------|
| 画面 | [ui-spec.md](../../ui-spec.md)（見た目は変えない） |
| 画面 E2E | [e2e-cases.md](../../e2e-cases.md) |
| 認証方針 | [tech-stack.md の認証](../../tech-stack.md#認証) |

## 作業文書

- [notes.md](notes.md) — 原因、影響、再現方法、直し方の案
- [tasks.md](tasks.md)

## やらないこと

- 見た目・文言の変更
- Google / LINE の設定、`/auth/callback` と `/auth/continue` の動作の変更
- DB / RLS の変更
- セキュリティ監査（`docs/security-audit` ブランチ）
