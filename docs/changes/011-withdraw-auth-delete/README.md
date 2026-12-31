# 011 退会時の Auth 削除の失敗を検知する

状態: **未着手**（調査まで完了。修正は別セッションで行う）

## 目的

アプリの退会で `auth.users` の削除に失敗しても、成功したように見える。失敗を検知し、残ったアカウントを消せるようにする。

## 正

| 種類 | ファイル |
|------|----------|
| 退会の仕様 | [overview.md の退会](../../overview.md#退会墓石) |
| 制約・関数 | [er.md](../../er.md) |
| 画面 | [ui-spec.md](../../ui-spec.md) |
| DB テスト | [test-cases.md の `withdraw_account`](../../test-cases.md#withdraw_account)（F-withdraw-06。関数の後に `auth.users` が残っても墓石） |

## 作業文書

- [kickoff.md](kickoff.md) — 原因、影響、決めること
- [tasks.md](tasks.md)

## やらないこと

- `withdraw_account` と RLS の変更
- 墓石の形、麻雀グループからの離脱の仕様の変更
- セキュリティ監査の退会の検証（`docs/security-audit`）。本件の結果は監査の再開時に反映する
