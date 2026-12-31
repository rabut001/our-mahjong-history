# 021 Supabase CLI を 3 系に上げる

状態: **完了**

## 目的

Supabase CLI を 2.122.1 から 3 系に上げる。新しい機能と修正は 3 系が中心になる。3 系では接続先の指定方法が変わるので、[検証用の環境](../023-staging-environment/)で本番と検証用の 2 つに migration を反映する手順を作る前に済ませる。

使う版は 3.8.0（2026-12-22 公開）。公開から 7 日以上たった 3 系の最新で、Dependabot の `cooldown` と同じ条件で選んだ。

## このリポジトリへの影響

2026-12-31 に[移行ガイド](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)と 3.0.0〜3.8.0 の[リリースノート](https://github.com/supabase/cli/releases)を読み、`--help` と実行結果で確かめた。

| 変わること | したこと |
|------------|----------|
| 接続先を省くとローカルになる。`--linked` は非推奨で、`--remote` に変わる | [本番への反映の手順](../../development.md#本番への-migration-の反映)と `check-grants.sh` の引数を `--remote` にした。付け忘れてもエラーにならないので、出力の `Target:` を見る手順を足した |
| `--local` は意味を持たず、警告が出る | `ci.yml`、`scripts/check.sh`、`run-security-advisors.sh`、`check-grants.sh`、型を作るコマンドから外した |
| ホストされたプロジェクトを変えるコマンドは、確認を求める。既定の答えは「いいえ」で、対話できない実行と AI からの実行では、`--yes` が無いと失敗する | `db push` に関わる。[決定](#決定)のとおり |
| `db query` を本番に対して実行するときも、確認の対象になる | `check-grants.sh` に `--read-only` を付けた。読み取り専用で実行され、確認は要らない |
| `[auth.email]` と `[auth.sms]` の `enable_signup` が非推奨になり、`enabled` に変わる | `config.toml` を直した。`[auth]` の `enable_signup` はそのまま |
| `[experimental]` の `orioledb_version` が廃止（空なら読める） | `config.toml` から消した |
| 環境変数 `SUPABASE_*` が `config.toml` より優先される | 今は影響なし。検証用の環境を作るときに注意する |
| `[inbucket]` を読めない。`status` の `INBUCKET_URL` が無くなる | 影響なし。`[local_smtp]` になっていて、`INBUCKET_URL` は使っていない |

変わらなかったこと: `status -o env` のうち使っている変数、`db query --output json` と `db advisors --output-format json` の形、`--workdir` のラッパー、`gen types` の出力（2.122.1 と 3.8.0 で同じ）。

型のファイルは作り直した。差分は CLI 3 系によるものではなく、前に作った版が古かったため。空の `ComputedFields` が増え、引数の無い関数の書き方が変わっただけ。今の CLI は整形せずに出力するので、整形も手順に入れた。

## 決定

2026-12-31 にユーザーと決めた。

| 対象 | 決定 |
|------|------|
| 本番への反映での `--yes` | AI が実行するときは、ユーザーが反映する対象（`--dry-run` の結果）を見て依頼した後だけ付ける |

ほかに決めたこと:

| 対象 | 決定 |
|------|------|
| `docs/auth.md` の LINE の行 | 3 系でも `config.toml` には書けない。設定のスキーマで、`[auth.external]` は決まった名前しか受け付けない。版の数字を外して、書けないことだけを残した |
| Dependabot | `supabase` の据え置きを外した。次のメジャー（4 系）は、ふつうのメジャーと同じく 1 つの PR で届く。4 系で消える指定は、もう使っていない。CI はローカルの DB しか使わないので、[本番に対するコマンドは手で確かめる](../../development.md#見るところ) |

## 検証

手元の DB は、`supabase link` で控えた本番の版の部品で動く。CI は CLI の既定の版で動くので、別のプロジェクト名とポートで、最初から作った一時的な DB でも確かめた。

| 部品 | 手元（本番に合わせた版） | 一時的な DB（CI と同じ） |
|------|--------------------|--------------------------|
| Postgres | 17.6.1.155 | 17.12.0.012 |
| PostgREST | 14.15 | 16.8 |
| Auth | 2.195.0 | 2.200.0 |

| 確かめたこと | 結果 |
|--------------|------|
| 上げた後の、手元の DB の行数 | すべての表で同じ |
| `bash scripts/check.sh` の `web` / `db` / `e2e`、`npm run build` | 合格 |
| 一時的な DB で、CI の `db` job と同じ検査。対話なし | 合格。権限は 167 件一致 |
| 一時的な DB で、CI と同じくビルドしてから Playwright | 18 件合格 |
| 一時的な DB に、RLS の無い表、`search_path` の無い関数、一覧に無い GRANT、型の誤り、失敗する pgTAP を入れる | それぞれの検査が失敗する |
| 本番に対する `migration list`、`db push --dry-run`、`check-grants.sh`。どれも変更しない | 成功。11 件とも反映済み、167 件一致 |
| 非推奨の指定の警告 | 出ない |

確かめていないこと: `--yes` を付けない `db push` が、本番で失敗すること。本番を変えるコマンドなので実行していない。根拠は移行ガイドだけ。一時的な DB の URL を `--remote=` に渡しても、ホストされたプロジェクトとは見なされず、確認なしで反映された。

`db advisors` は「将来、非推奨にする予定」と表示する。今も動き、代わりとされる `supabase issues` への移行は、非推奨になったときに考える。

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 試験段階の新しいローカル環境（`SUPABASE_EXPERIMENTAL_STACK`）
- Postgres のメジャー更新
- `check-grants.sh` で、本番以外のプロジェクトを指定できるようにすること（[023](../023-staging-environment/) で考える）
