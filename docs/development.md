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
| `bash scripts/check.sh web` | lint / 型 / 体裁 / Vitest / [据え置きの点検](#据え置き中の版の通知)のテスト |
| `bash scripts/check.sh db` | DB の静的検査 / pgTAP / PostgREST。先に `supabase start` |
| `bash scripts/check.sh e2e` | Playwright。先に `supabase start`。ローカル DB にテスト用の行が残る |
| `bash scripts/check.sh all` | 上の 3 つ |

中身を変えるときは `.github/workflows/ci.yml` と揃える。e2e だけは起動方法が違う（CI はビルド済み、手元は開発サーバ）。

## 依存の更新 PR

[Dependabot](tech-stack.md#依存の自動更新) が作る PR の扱い方。マージは 1 件ずつ、ユーザーの了承を得てから行う。`docs/changes/` のフォルダは作らない。上げるためにコードや手順を大きく直すときだけ、ふつうの変更として進める。

### 見るところ

1. CI の `db` / `web` / `e2e` がすべて合格している
2. 種類。マイナーとパッチはまとめて届く。メジャーは、PR に載る変更点で、動かなくなるものが無いかを読む
3. CI で分からないこと。次は合格しても確かめられていない

| 分からないこと | 手で確かめるとき |
|----------------|------------------|
| 開発コンテナを作り直せるか（CI は Dockerfile をビルドしない） | Playwright か Node.js の版が変わる |
| Google / LINE のログイン、パスワード再設定メール、退会（E2E の対象外） | `@supabase/*` か `next` が上がる。マージ後に本番で見る |
| サーバー側の描画エラー（ブラウザで描画し直すと合格する） | `next` か `react` が上がる。開発サーバのログを見る |
| 本番に対する Supabase CLI のコマンド（CI はローカルの DB だけ） | Supabase CLI のメジャーが上がる。変更点を読み、[反映の手順](#本番への-migration-の反映)の 1・2・5 を実行する（本番は変わらない） |
| ほかの更新 PR と一緒に入れたときに動くか | 続けて 2 件以上入れる。下の手順で防ぐ |

### 入れる

何件もあるときは、本番で動く部品の更新（本番用のまとめ、`next` や `react` のメジャー）を最後にする。問題が出たときに、1 つ前のデプロイへ戻すだけで済む。

1. 1 件だけマージする。npm の更新は、本番へデプロイされる
2. 本番でログインと主な画面を開き、動くことを見る
3. 次の PR に `@dependabot rebase` とコメントし、最新の `main` の上で CI が合格し直してからマージする

手元では、`main` を取り込んだ後に `npm ci` をやり直す。Supabase CLI が上がったら `supabase stop` してから起動し直し、Playwright が上がったら[開発コンテナを作り直す](environment.md#版の指定)。

### CI が失敗したとき

- **直す**: Claude Code に頼む。Dependabot のブランチにコミットを足すと、以後その PR は自動で rebase されない
- **次の版を待つ**: 開いたままにする。新しい版が出ると置き換わる。30 日マージしないと、自動の rebase は止まる
- **見送る**: 次の手順で据え置く

### 見送る（据え置く）

PR を閉じるだけにしない。理由が残らず、メジャーを閉じた場合は、その依存のマイナーとパッチも届かなくなる。

1. `.github/dependabot.yml` の `ignore` に足し、すぐ上にコメントで「理由」「解除」「点検」を書く。書き方はそのファイルにある。抜けていると CI の `web` が失敗する
2. PR で入れてから、更新 PR を閉じる

一覧の Issue には、次の点検で自動で載る。

`@dependabot ignore` のコメントは使わない。止めたことがリポジトリに残らない。

`versions` で据え置いた範囲は、脆弱性の更新 PR も止まる。GitHub の Security タブに警告が残っていないかを見て、残っていたら手で直す。`update-types` で据え置いたものは止まらない。

### 据え置き中の版の通知

ワークフロー [Held updates](https://github.com/rabut001/our-mahjong-history/actions/workflows/held-updates.yml) が週 1 回、据え置いた依存と Node.js のメジャーを点検し、[ラベル `held-updates` の Issue](https://github.com/rabut001/our-mahjong-history/issues?q=is%3Aissue+label%3Aheld-updates) を書き直す。新しく上げられるようになったときは、Issue にコメントが付く。

コメントが付いたら、上げるかをユーザーが決める。対応範囲が合っただけで、動くことは確かめていない。

- **据え置いた依存**: `ignore` から、コメントごと外す PR を出す。次の確認で更新 PR が届くので、ふつうの更新として見る
- **Node.js**: ふつうの変更として進める。`engines.node` と `@types/node` を[一緒に上げる](environment.md#版の指定)
- **今は上げない**: 何もしない。同じ内容では、もう通知されない。Issue は閉じない（閉じても、次の点検で開き直される）

次のときは、点検ができていない。

- **ワークフローが失敗した**: 調べられなかった（Issue は前回のまま残る）か、Issue が 2 つ以上開いている（余分なものを閉じる）。理由はログに出る
- **Issue の「最終点検」が 2 週間より前**: 定期実行が止まっている。公開リポジトリで 60 日間活動が無いと、GitHub が自動で止める。Actions の画面で有効に戻し、「Run workflow」で動かす

手元で試すには次を実行する。Issue には書かず、書く内容だけを出す。

```bash
bash scripts/in-container.sh 'node scripts/held-updates/check.mjs | node scripts/held-updates/report.mjs --dry-run'
```

### 本番で問題が出たとき

1. Vercel の Dashboard で、1 つ前のデプロイに戻す（[Instant Rollback](https://vercel.com/docs/instant-rollback)）。戻した後は、`main` に入れても本番に自動で出なくなる
2. 更新 PR を取り消す PR を作り、マージする
3. 同じ版がまた届かないように、直るまで[据え置く](#見送る据え置く)
4. Vercel で、取り消した後のデプロイを本番に出す（Promote）。自動で出る状態にも戻る

## 本番への migration の反映

PR のマージでは反映されない。migration を含む PR をマージしたら、ユーザーの依頼を受けて次を行う。

接続先を省くとローカルの DB が相手になり、エラーにもならない。本番に対して実行するときは `--remote` を最後に付け、出力の `Target:` が本番（`production`）になっていることを毎回見る。

1. `supabase migration list --remote` で未反映の一覧を見る。ログインが切れていたら、ユーザーが `supabase login --no-browser` を実行する
2. `supabase db push --dry-run --remote` で、反映される対象が想定どおりかを確かめる
3. 既存のデータを消す・変える migration は、対象の行を先に SQL Editor で確かめる
4. `supabase db push --remote` で反映し、もう一度 1 を実行して漏れがないことを確かめる。確認を求められ、既定の答えは「いいえ」。AI は確認に答えられないので `--yes` を付ける。付けてよいのは、ユーザーが 2 の結果で対象を見たうえで、反映を依頼した後だけ
5. `bash supabase/ci/check-grants.sh --remote` で、本番の権限が[許可の一覧](tech-stack.md#db-の静的検査)と一致することを確かめる。CI と同じ検査で、読み取りだけ。違いが出たら、そこで止めてユーザーに報告する。本番を直接直さず、原因を調べて migration で直す

アプリはマージで先にデプロイされる。反映前の DB で壊れる変更は、先に migration だけを反映できるように PR を分ける。
