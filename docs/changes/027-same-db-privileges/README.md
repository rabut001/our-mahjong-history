# 027 DB の権限を手元・CI・本番で同じにする

状態: **完了**

## 目的

環境ごとの「既定の権限」の違いに左右されず、DB の権限が手元・CI・本番で同じになるようにする。

独自の API サーバーは無く、アクセス制御は RLS と、表・関数の権限に頼る。権限の付け間違いや付け忘れは、そのまま漏れや故障になる。

## 原因

`postgres` が `public` に作るものを、API のロールに自動で公開するかどうかが、環境で違う。

| 環境 | 既定の権限（2026-12-31） |
|------|--------------------------|
| 本番 | 厳しい。関数とシーケンスは公開しない。表には TRUNCATE / REFERENCES / TRIGGER / MAINTAIN だけが付く |
| CI | 甘い。Supabase CLI 2.116.0 以降の既定で、すべて公開する |
| 手元 | DB を作ったときの CLI の版で決まる。作り直すと CI と同じになる |

そのため、次のことが起きる。

- GRANT の書き忘れが手元と CI では見えず、本番でだけ動かない
- 新しい表に付く TRUNCATE には RLS が効かない
- 関数の `PUBLIC` への EXECUTE は Postgres 本体の既定で、書き忘れると本番でも未ログインで呼べる

[026](../026-revoke-anon-execute/) は今ある関数 4 本を直した。検証用の環境（[023](../023-staging-environment/)）は、本番と同じ条件で試せるだけで、書き忘れ自体は防がない。

## 決定

2026-12-31 にユーザーと決めた。

| 対象 | 決定 |
|------|------|
| 既定の権限 | migration でなくす。これから作るものは、GRANT を書くまで `anon` / `authenticated` / `service_role` / `PUBLIC` のどれにも公開されない。SQL は [Supabase の文書](https://supabase.com/docs/guides/api/securing-your-api)の「Revoke default privileges」のとおり |
| 今あるもの | 環境で違っていた、RPC 7 本の `service_role` の EXECUTE を外す。`private` の関数 6 本に残っていた `PUBLIC` の EXECUTE も外す。`nullify_if_blank` は `profiles` の更新で使うので、`authenticated` と `service_role` に明示して付ける |
| 検査 | 実際の権限を、許可の一覧と完全に一致するかで見る（M-13）。一覧は検査の SQL の中に書き、権限の正とする。DEFINER だけを見ていた `check-definer-grants` と、重なる pgTAP の 7 ケース（M-03〜M-05、M-07〜M-09b）は消した |
| 検査の範囲 | 表・列・シーケンス・関数に加えて、スキーマの権限、ロールの継承、既定の権限も見る。`service_role` も含める。権限を出さない表や関数も、一覧に「権限なし」と書く |
| 本番 | 同じ SQL を、反映のたびに読み取りだけで実行する（[手順](../../development.md#本番への-migration-の反映)） |
| `config.toml` | `auto_expose_new_tables` は書かない |

026 では `ALTER DEFAULT PRIVILEGES` を「今ある 4 本は直らない」という理由で採らなかった。027 の目的は、これから作るものの条件を揃えることなので、採る。

`service_role` を外す影響: アプリが `service_role` を使うのは、退会時に Auth Admin で `auth.users` を消すところだけ。表も RPC も使わない。今ある表の権限は変えない。今後 `service_role` で使うものを作るときは、GRANT を書く。

採らなかった案:

- `auto_expose_new_tables = false` に固定する: 027 の後は、どちらでも権限が同じになる（[検証](#検証)）。固定しなければ、CI が甘い出発点から作るたびに、migration だけで正しい権限になることを確かめられる。厳しい側は本番での検査が受け持つ。設定項目は廃止の予定
- `anon` / `authenticated` / `PUBLIC` だけを見る: `service_role` の違いが残っても分からない
- pgTAP の権限のケースも残す: 同じ事実が 2 か所になる。未ログインで実際に失敗することを見る `R-anon-*` と `F-*` は残した

## 検証

Supabase CLI 2.122.1。甘い設定（`true`）と厳しい設定（`false`）の一時的な DB を、別のプロジェクト名とポートで作って比べた。

| 確かめたこと | 結果 |
|--------------|------|
| 027 の前の、2 つの DB の権限の差（全スキーマ） | 10 か所（既定の権限 3、RPC 7 本の `service_role`） |
| 027 の後の差。適用済みの DB への追加と、最初からの作り直しの両方 | 0 |
| 静的検査、M-13、pgTAP、PostgREST | 2 つとも合格 |
| わざと変えた 17 通り（下） | 2 つとも、すべて検出し、結果の内容も同じ |
| 手元の DB で `bash scripts/check.sh db` | 合格 |

17 通り: 関数と表（GRANT も一覧も忘れる、`anon` に付ける）、関数を `PUBLIC` に付ける、DEFINER の関数を `authenticated` に付ける、列、シーケンス、ビュー、一覧にある表・列・関数の GRANT 漏れ、INVOKER から DEFINER への変更、GRANT OPTION、スキーマの USAGE、既定の権限が元に戻る（表、関数の `PUBLIC`）。

本番での実行は、[反映の手順](../../development.md#本番への-migration-の反映)の中で行う。

## 正

| 種類 | ファイル |
|------|----------|
| 権限の一覧 | [`supabase/ci/check-grants.sql`](../../../supabase/ci/check-grants.sql) |
| 検査の説明 | [tech-stack.md](../../tech-stack.md#db-の静的検査) |
| 表や関数を作るときの決まり | [er.md](../../er.md#権限の付け方) |
| DB ケース | [test-cases.md](../../test-cases.md#メタテスト)（M-13） |
| 本番での確認 | [development.md](../../development.md#本番への-migration-の反映) |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- DEFINER 関数の中の、所属確認の漏れを見つける仕組み（pgTAP の役目）
- 検証用の環境（[023](../023-staging-environment/)）
- `public` / `private` 以外のスキーマの権限
