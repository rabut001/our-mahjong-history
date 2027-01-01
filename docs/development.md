# 開発の進め方

変更の進め方と、検証・本番への反映の手順。環境の作り方は [environment.md](environment.md)。共通ルールと、どの文書をいつ直すかは [AGENTS.md](../AGENTS.md)。

## 変更の進め方

修正・改善・機能の追加は、すべて [docs/changes/](changes/) で管理する。1 変更 = 1 フォルダ。書式は [changes/README.md](changes/README.md)。

1. **決める**: フォルダを作り、目的・決定・やらないことを書く。判断に迷う点は、実装の前にユーザーと決める
2. **テストケースを直す**: 変わるケースがあれば、実装より前に直す（[test-cases.md](test-cases.md) / [calc-cases.md](calc-cases.md) / [e2e-cases.md](e2e-cases.md)）
3. **実装する**: 小さく区切り、確認しながら進める。仕様や UI が変わったら、その正の文書も同じ変更の中で直す
4. **検証する**: 変更した範囲の[検証](#検証)を通す。画面を変えたら、スマホの幅（375px）でも確かめる。migration か認証に関わる変更は、[検証用の環境](#検証用の環境で確かめる)でも確かめる
5. **完了にする**: 変更の状態を「完了」にし、[status.md](status.md) の次のアクションを進める。マージされた後の状態として書く
6. **取り込む**: PR を作り、CI の合格後にマージする。migration があれば[本番へ反映](#本番への-migration-の反映)する

### PR は完了の状態で出す

実装と、完了にする文書の更新を、同じ PR に入れる。完了を記録するためだけの PR は作らない。

- PR の作成・マージと、本番への migration の反映は、完了の条件にしない。`tasks.md` の項目にも書かない
- レビューで直すことになったら、同じ PR の中で直す

**例外**: `main` に入るまで動かせないもの（定期実行のワークフローなど）を変えるとき。DB、ログイン、メール、退会は[検証用の環境](#検証用の環境で確かめる)で確かめられるので、例外にしない。

1. 状態は「作業中」のまま PR を出す。残る確認を、`tasks.md` の「マージ後の確認」と PR の説明に書く
2. マージ後に確かめる
3. 完了にする PR を出す

---

## 検証

CI と同じ内容を手元で実行する。ホストからでもコンテナの中からでも同じ。

| コマンド | 内容 |
|----------|------|
| `bash scripts/check.sh web` | lint / 型 / 体裁 / Vitest / [据え置きの点検](#据え置き中の版の通知)のテスト |
| `bash scripts/check.sh db` | DB の静的検査 / pgTAP / PostgREST / 同時の操作。先に `supabase start` |
| `bash scripts/check.sh e2e` | Playwright。先に `supabase start`。ローカル DB にテスト用の行が残る |
| `bash scripts/check.sh all` | 上の 3 つ |

中身を変えるときは `.github/workflows/ci.yml` と揃える。e2e だけは起動方法が違う（CI はビルド済み、手元は開発サーバ）。

## 検証用の環境で確かめる

`staging` ブランチの中身が、[検証用の Preview](https://our-mahjong-history-git-staging-rabut001s-projects.vercel.app) に出る。つながる先は、本番とは別の Supabase プロジェクト（構成は [tech-stack.md](tech-stack.md#デプロイ)）。確かめたい PR のブランチを写して使い、同時に確かめるのは 1 件だけ。`staging` は `main` に入れない。

| 変えたもの | 確かめること |
|------------|--------------|
| migration | [DB の変更を確かめる流れ](#db-の変更を確かめる流れ)。必ず行う |
| `@supabase/*`、`next`、`proxy.ts`、`web/src/lib/supabase/`、認証の設定 | Google と LINE のログイン、メールのコードでの登録と 2 回目のログイン、退会 |
| [データ API の入口](er.md#データ-api-の入口)の関数 | migration を反映する前からログインしていたブラウザで、反映の後もそのまま読み書きできること。ログアウトし、ログインし直しても同じこと |
| 退会に関わる関数やコード | 退会した後にログインできないこと。Auth の利用者が消えていること |
| ログイン・登録の画面 | スマホの実機でのログイン |

写したら、変えたものによらず見ること: [テスト用のアカウント](#テスト用のアカウント)にメールのコードでログインし、トップ → 麻雀グループ → 大会 → 試合を順に開き、試合を 1 件追加し、ログアウトする。どれにも当てはまらない変更は、写さなくてよい。

### 写し方

```bash
git push --force-with-lease origin HEAD:staging
```

- push は、ほかと同じくユーザーの依頼を受けて行う
- Dependabot の PR は `git fetch origin` の後に `origin/<ブランチ名>:staging` を写す。新しいパッケージがビルド中に検証用の接続情報を読めるので、写す前に中身を見る
- 写した commit に `web/` の変更が無ければ、ビルドは省かれて前の Preview が残る。アプリの中身は同じ
- 本番に出ている commit をそのまま写しても、新しい Preview は作られないことがある
- `staging` への push では CI は動かない。PR の CI で見る

### 開き方

自分だけが開ける。ブラウザごとに、最初の 1 回は Vercel のログインが要る。スマホも同じ。

- ログインのコードのメールは、本番と同じ SMTP で実際に届く。**実在しない宛先には送らない**。届かないメールが続くと、差出人の評価が下がり、本番のメールも届きにくくなる
- 登録を試すときは、自分のアドレスを使う。Google で登録したのと同じアドレスなら、[同じ利用者](auth.md#ログインの経路)でログインになる。初めての登録を見るには、[テスト用のアカウント](#テスト用のアカウント)と同じ形で、違う別名を使う
- LINE のチャネルと Google のアプリは公開していない。ログインできるのは、LINE はチャネルの権限を持つ人、Google はテストユーザーに登録した人だけ

7 日ほど使わないと、検証用の Supabase プロジェクトは止まる。Dashboard の「Resume project」で戻す。1 年を過ぎると戻せない。

### テスト用のアカウント

DB を[作り直す](#db-の変更を確かめる流れ)と、記録の入ったアカウントが 5 つできる（[一覧](../supabase/tests/staging-seed.inc)）。宛先は、自分のアドレスに `+` を付けた別名で、コードは自分の受信箱に届く。本番と同じ画面と流れで入る。

1. 手元の `.env.staging.local`（git 管理外）に、1 行書く。最初の 1 回だけ。`+` 付きの別名に届くもの（Gmail など）を使う

   ```
   STAGING_TEST_EMAIL=<名前>@<ドメイン>
   ```

2. `bash scripts/staging-db.sh rebuild` で作り直す
3. 検証用の画面で `<名前>+staging-1@<ドメイン>` を入れ、届いたコードでログインする

| 別名 | 使いどころ |
|------|------------|
| `+staging-1`、`+staging-2` | 記録のある麻雀グループのメンバー |
| `+staging-new` | 所属が無く、表示名をまだ決めていない人 |
| `+staging-left` | 麻雀グループを抜けた人 |
| `+staging-withdrawn` | 退会した人。入ると、新しい人として登録される |

アドレスは検証用の DB にだけ入る。リポジトリ、Issue と PR、変更のフォルダには書かない。

### DB の変更を確かめる流れ

検証用の DB は [`scripts/staging-db.sh`](../scripts/staging-db.sh) で操作する。残すデータは無く、いつでも作り直してよい。接続先が本番なら、何もせずに止まる。

本番では、マージするとアプリが先に出て、migration は後から手で反映する。同じ順で試す。

1. `git fetch origin` の後、`bash scripts/staging-db.sh rebuild` で、DB を `main` の状態（`main` の migration とテスト用のデータ）に作り直す。自分で登録したアカウントも消える
2. PR のブランチを `staging` に[写す](#写し方)。**新しいアプリと、古い DB** の組み合わせで、主な画面が壊れないかを見る。壊れるなら、[migration を先に反映できるように PR を分ける](#本番への-migration-の反映)
3. PR のブランチで `bash scripts/staging-db.sh push` を実行し、migration を反映する。データがあっても失敗しないこと、続けて動く検査で権限が一覧と一致することを見る
4. 前からある行が残っていることと、新しい列の値が想定どおりなことを見る
5. Preview で、変えた表を使う画面を読み、保存する。前からあるデータと、新しく作るデータの両方で試す

PR の中で migration を書き直したら、1 からやり直す。反映済みの migration は、中身を変えても再び反映されない。

ここで分からないこと: 本番にだけある、想定外のデータ。制約を足す・値を変える migration は、[反映の手順](#本番への-migration-の反映)の 3 で本番の行を見る。

## 依存の更新 PR

[Dependabot](tech-stack.md#依存の自動更新) が作る PR の扱い方。マージは 1 件ずつ、ユーザーの了承を得てから行う。`docs/changes/` のフォルダは作らない。上げるためにコードや手順を大きく直すときだけ、ふつうの変更として進める。

### 見るところ

1. CI の `db` / `web` / `e2e` がすべて合格している
2. 種類。マイナーとパッチはまとめて届く。メジャーは、PR に載る変更点で、動かなくなるものが無いかを読む
3. CI で分からないこと。次は合格しても確かめられていない

| 分からないこと | 手で確かめるとき |
|----------------|------------------|
| 開発コンテナを作り直せるか（CI は Dockerfile をビルドしない） | Playwright か Node.js の版が変わる |
| Google / LINE のログイン、実際に届くコードのメール、退会（E2E の対象外） | `@supabase/*` か `next` が上がる。マージの前に[検証用の環境](#検証用の環境で確かめる)で見る |
| サーバー側の描画エラー（ブラウザで描画し直すと合格する） | `next` か `react` が上がる。開発サーバのログを見る |
| 本番に対する Supabase CLI のコマンド（CI はローカルの DB だけ） | Supabase CLI のメジャーが上がる。変更点を読み、[反映の手順](#本番への-migration-の反映)の 1・2・5 を実行する（本番は変わらない） |
| ほかの更新 PR と一緒に入れたときに動くか | 続けて 2 件以上入れる。下の手順で防ぐ |

### 脆弱性を直す期限

依存（間接の依存、GitHub Actions、Node.js を含む）の脆弱性は、GitHub の警告が届いた日か、ほかで気づいた日から、次の期限までに直す。本番で動くものは、本番に出すまでを数える。危険度は GitHub の警告（Security タブ）の値を使う。

| 危険度 | 期限 |
|--------|------|
| Critical、High | 7 日 |
| Moderate | 30 日 |
| Low | 90 日 |

- 直した版が無いとき、上げると動かないときは、期限までに、その依存を外すか、使い方を変えるか、影響が無いことを確かめる
- 影響が無いと確かめたら、Security タブで理由を書いて警告を閉じる。閉じたものと、GitHub が自動で閉じたもの（開発用で影響が小さいもの）には、期限は無い
- 期限に間に合わないときは、どうするかをユーザーが決める。直るまで、公開される文書や PR に、どの脆弱性かを書かない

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

先に[検証用の環境](#db-の変更を確かめる流れ)で確かめておく。

接続先を省くとローカルの DB が相手になり、エラーにもならない。本番に対して実行するときは `--remote` を最後に付け、出力の `Target:` が本番の `our-mahjong-history` になっていることを毎回見る。末尾の `production` は検証用でも付くので、名前で見分ける。CLI のリンクは本番のまま変えない。

1. `supabase migration list --remote` で未反映の一覧を見る。ログインが切れていたら、ユーザーが `supabase login --no-browser` を実行する
2. `supabase db push --dry-run --remote` で、反映される対象が想定どおりかを確かめる
3. 既存のデータを消す・変える migration は、対象の行を先に SQL Editor で確かめる
4. `supabase db push --remote` で反映し、もう一度 1 を実行して漏れがないことを確かめる。確認を求められ、既定の答えは「いいえ」。AI は確認に答えられないので `--yes` を付ける。付けてよいのは、ユーザーが 2 の結果で対象を見たうえで、反映を依頼した後だけ
5. `bash supabase/ci/check-grants.sh --remote` で、本番の権限が[許可の一覧](tech-stack.md#db-の静的検査)と一致することを確かめる。CI と同じ検査で、読み取りだけ。違いが出たら、そこで止めてユーザーに報告する。本番を直接直さず、原因を調べて migration で直す

アプリはマージで先にデプロイされる。反映前の DB で壊れる変更は、先に migration だけを反映できるように PR を分ける。

### データ API の入口の関数を止める

[入口の関数](er.md#データ-api-の入口)に問題があると、ログイン中の全員が読み書きできなくなる。反映した直後は、本番でログインし、画面を開いて保存できることを必ず見る。だめなら、Dashboard の SQL Editor（データ API を通らない）で止める。アプリのデプロイは戻さなくてよい。

1. 関数を、何もしない中身に替える。次の要求から効く

   ```sql
   create or replace function private.check_api_request() returns void
   language sql stable security definer set search_path = '' as 'select';
   ```

2. それでも直らないときは、呼ぶ設定を外す

   ```sql
   alter role authenticator reset pgrst.db_pre_request;
   notify pgrst, 'reload config';
   ```

どちらの場合も、関数は消さない。設定が残ったまま関数が無くなると、すべての要求が失敗する。`alter role … reset all` も使わない。ほかの設定まで消える。

原因が分かったら、直した関数を新しい migration で入れる（`create or replace function`）。2 を行ったときは、同じ migration で設定も付け直す。

今の設定は、次で見られる。`pgrst.db_pre_request=private.check_api_request` があれば、呼ばれている。

```sql
select setconfig from pg_db_role_setting where setrole = 'authenticator'::regrole;
```
