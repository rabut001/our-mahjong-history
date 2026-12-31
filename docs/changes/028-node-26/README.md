# 028 Node.js を 26 に上げる

状態: **未着手**（始める時期は[着手時に決める](#決めること)）

## 目的

開発・CI・本番の Node.js を 24 から 26 に上げる。26 は LTS になり、Vercel も対応している（[022](../022-held-updates-check/) の点検で見つかった）。Dependabot は Node.js のメジャーを扱わず、点検も知らせるだけなので、手で上げる。

急がない。24 のサポートは 2028-04-30 まで、26 は 2029-04-30 まで（[Node.js の予定](https://github.com/nodejs/Release)）。

## このリポジトリへの影響

2026-12-31 に調べた。まだ試していない。

| 場所 | 内容 |
|------|------|
| `web/package.json` | `engines.node` を `26.x`、`@types/node` を `^26` にし、lockfile を作り直す。版を書くのはここだけ（[版の指定](../../environment.md#版の指定)） |
| 開発コンテナ | 作り直す。元のイメージ（`node:26-bookworm-slim`）はある。作り直すと `supabase login` の状態が消えるので、ユーザーがログインし直す |
| CI | `setup-node` が `engines.node` を読むので、変更は要らない |
| 本番（Vercel） | `engines.node` がプロジェクトの設定より優先されるので、マージすると 26 でビルドされ、動く |
| 直接・間接の依存 | lockfile の `engines` に、26 を外しているものは無い（`@img/sharp-win32-ia32` を除く。使わない） |
| npm | 24 と 26 の最新はどちらも npm 11 系。lockfile の形式は変わらない見込み |
| 点検（022） | `engines.node` を読むので、上げれば「26 に上げられる」は消える。`@types/node` の `ignore` は残す |

### 気を付ける変更点

- **`fetch` が HTTP/2 を使う**。Vercel の 26 では、対応しているサーバーとの通信が HTTP/2 になる。サーバー側から Supabase を呼ぶ通信が当てはまる見込み。`response.statusText` は空になる。問題が出たら、環境変数 `VERCEL_FETCH_DISABLE_H2=1` で戻せる（[文書](https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration)）。手元の Supabase は `http` なので、手元と CI では確かめられない
- **サーバー側にも `localStorage` がある**。25 から、Web Storage が既定で有効になった（[25.0.0](https://nodejs.org/en/blog/release/v25.0.0)）。`localStorage` の有無でブラウザかどうかを見分けるコードは、サーバー側の描画で動きが変わりうる。`@supabase/auth-js` に、有無を見る処理がある。[009](../009-auth-form-ssr/) のような描画エラーが出ないかを、開発サーバのログで見る
- 25 と 26 で消えた機能の一覧は、[25.0.0](https://nodejs.org/en/blog/release/v25.0.0) と [26.0.0](https://nodejs.org/en/blog/release/v26.0.0) にある。アプリのコードで直接使っているものがあるかは、着手時に確かめる

## 決めること

- **始める時期**。推奨は [023](../023-staging-environment/) の後。HTTP/2 での Supabase との通信は、今は本番でしか確かめられない。検証用の環境があれば、マージ前に確かめられる

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- ほかの依存の更新。26 で動かすために要るものだけを上げる
- Node.js のメジャーを自動で上げる仕組み
