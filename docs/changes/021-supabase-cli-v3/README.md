# 021 Supabase CLI を 3 系に上げる

状態: **未着手**

## 目的

Supabase CLI を 2.114.0 から 3 系に上げる。新しい機能と修正は 3 系が中心になる。3 系では接続先の指定方法が変わるので、[検証用の環境](../023-staging-environment/)で本番と検証用の 2 つに migration を反映する手順を作る前に済ませる。

## このリポジトリへの影響

2026-12-31 に[移行ガイド](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)と[リリースノート](https://github.com/supabase/cli/releases/tag/v3.0.0)を読んで整理した（最新は 3.8.0）。まだ試していない。

| 変わること | 影響する場所 |
|------------|--------------|
| 接続先を省くとローカルになる。`--linked` などは非推奨になり、`--remote` に変わる（警告は出るが動く） | [development.md の反映手順](../../development.md#本番への-migration-の反映)、[status.md](../../status.md) |
| ホストされたプロジェクトを変えるコマンドは、確認を求める。既定の答えは「いいえ」で、対話できない実行では `--yes` が無いと失敗する | `db push`。AI が実行するときも対話できない |
| `--local` は意味を持たず、警告が出る | `ci.yml`、`scripts/check.sh`、`supabase/ci/run-security-advisors.sh`、[tech-stack.md](../../tech-stack.md#db-の変更) |
| 環境変数 `SUPABASE_*` が `config.toml` より優先される | 検証用の環境を作るときに注意する |
| `[inbucket]` を読めない | 影響なし。`config.toml` は `[local_smtp]` になっている |

ローカルで動く Supabase のイメージの版も変わるので、DB テストの結果が変わることがある。

## 着手時に決めること

| 対象 | 案 |
|------|------|
| 本番への反映での `--yes` | AI が実行するときは、ユーザーが反映する対象（`--dry-run` の結果）を見て依頼した後だけ付ける。ユーザーに確認する |
| `docs/auth.md` の LINE の行 | 3 系の `config.toml` に書けるかを確かめ、結果に合わせて直す |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 試験段階の新しいローカル環境（`SUPABASE_EXPERIMENTAL_STACK`）
- Postgres のメジャー更新
