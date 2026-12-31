# 開発の進め方

変更の進め方と、検証・本番への反映の手順。環境の作り方は [environment.md](environment.md)。共通ルールと、どの文書をいつ直すかは [AGENTS.md](../AGENTS.md)。

## 変更の進め方

修正・改善・機能の追加は、すべて [docs/changes/](changes/) で管理する。1 変更 = 1 フォルダ。書式は [changes/README.md](changes/README.md)。

1. **決める**: フォルダを作り、目的・決定・やらないことを書く。判断に迷う点は、実装の前にユーザーと決める
2. **テストケースを直す**: 変わるケースがあれば、実装より前に直す（[test-cases.md](test-cases.md) / [calc-cases.md](calc-cases.md) / [e2e-cases.md](e2e-cases.md)）
3. **実装する**: 小さく区切り、確認しながら進める。仕様や UI が変わったら、その正の文書も同じ変更の中で直す
4. **検証する**: 変更した範囲の[検証](#検証)を通す。画面を変えたら、スマホの幅（375px）でも確かめる
5. **完了にする**: 変更の状態を「完了」にし、[status.md](status.md) の次のアクションを進める。マージされた後の状態として書く
6. **取り込む**: PR を作り、CI の合格後にマージする。migration があれば[本番へ反映](#本番への-migration-の反映)する

### PR は完了の状態で出す

実装と、完了にする文書の更新を、同じ PR に入れる。完了を記録するためだけの PR は作らない。

- PR の作成・マージと、本番への migration の反映は、完了の条件にしない。`tasks.md` の項目にも書かない
- レビューで直すことになったら、同じ PR の中で直す

**例外**: 開発環境ではどうしても確かめられないこと（本番だけで使える Google / LINE のログインなど）が残るとき。

1. 状態は「作業中」のまま PR を出す。残る確認を、`tasks.md` の「マージ後の確認」と PR の説明に書く
2. マージ後に本番で確かめる
3. 完了にする PR を出す

この例外は、[検証用の環境](status.md#予定)ができるまでの運用。

---

## 検証

CI と同じ内容を手元で実行する。ホストからでもコンテナの中からでも同じ。

| コマンド | 内容 |
|----------|------|
| `bash scripts/check.sh web` | lint / 型 / 体裁 / Vitest |
| `bash scripts/check.sh db` | DB の静的検査 / pgTAP / PostgREST。先に `supabase start` |
| `bash scripts/check.sh e2e` | Playwright。先に `supabase start`。ローカル DB にテスト用の行が残る |
| `bash scripts/check.sh all` | 上の 3 つ |

中身を変えるときは `.github/workflows/ci.yml` と揃える。e2e だけは起動方法が違う（CI はビルド済み、手元は開発サーバ）。

## 本番への migration の反映

PR のマージでは反映されない。migration を含む PR をマージしたら、ユーザーの依頼を受けて次を行う。

1. `supabase migration list --linked` で未反映の一覧を見る。ログインが切れていたら、ユーザーが `supabase login --no-browser` を実行する
2. `supabase db push --linked --dry-run` で、反映される対象が想定どおりかを確かめる
3. 既存のデータを消す・変える migration は、対象の行を先に SQL Editor で確かめる
4. `supabase db push --linked` で反映し、もう一度 1 を実行して漏れがないことを確かめる

アプリはマージで先にデプロイされる。反映前の DB で壊れる変更は、先に migration だけを反映できるように PR を分ける。
