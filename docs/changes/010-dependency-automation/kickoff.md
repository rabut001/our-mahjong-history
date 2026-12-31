# 010 キックオフ

2026-12-31 にユーザーと決めた。根拠にした事実は [notes.md](notes.md)。

## 決めたこと

| 論点 | 結論 | 理由 |
|------|------|------|
| 更新 PR を作る道具 | **Dependabot**（通常の更新と、脆弱性の更新の両方） | GitHub の標準機能で、第三者に書き込み権限を渡さずに済む。版の指定は [020](../020-single-version-source/) で `web/package.json` と lockfile に集まるので、Dependabot で足りる |
| 対象 | npm（`/web`）と GitHub Actions | Supabase CLI と Playwright も npm の依存として上がる |
| 頻度 | 週 1 回、金曜の朝（日本時間）。脆弱性の更新は見つかり次第 | 予定の時刻から遅れても、週末に見られる |
| 公開直後の版を待つ日数 | 通常の更新は 7 日。脆弱性の修正は待たない | 乗っ取られた版を取り込む危険を減らす |
| マージ | すべて人が行う | 数件を手でマージして様子を見てから、[024](../024-auto-merge-and-claude-fix/) で自動にする範囲を決める |
| CI が失敗したとき | 人が Claude Code に修正を頼む、次の版を待つ、閉じる、のどれか | 自動の修正は 024 |

### PR の分け方

| 種類 | 分け方 |
|------|--------|
| npm、開発用のマイナーとパッチ | まとめて 1 件 |
| npm、本番用のマイナーとパッチ | まとめて 1 件（`next`、`react`、`@supabase/*` など）。版を揃えるため、開発用の `eslint-config-next`、`@types/react`、`@types/react-dom` もここに入れる |
| npm のメジャー | 1 つずつ。ただし、版を揃える必要があるもの（`react` と `react-dom` など）は一緒に |
| GitHub Actions | npm とは別。メジャーも含めてまとめて 1 件 |

同時に開く npm の PR は 10 件まで。既定の 5 件では、保留中のメジャーがたまると、ほかの更新が届かなくなる。

最初の推奨は「小さく分ける」だった。週に何件も届くと見きれないので、危険の小さいものはまとめる。

### 据え置くもの

上げられないと分かっているものは、`dependabot.yml` の `ignore` で止める。止めたことを忘れないよう、理由と解除の条件をコメントで書き、[status.md](../../status.md#据え置き中の版) にも載せる。[022](../022-held-updates-check/) ができたら、点検は自動になる。

| 対象 | 理由 | 解除の条件 |
|------|------|------------|
| TypeScript 6.1 以上 | `typescript-eslint` 8 系（`eslint-config-next` 経由）が 6.1 未満しか対応していない | `typescript-eslint` が対応し、`eslint-config-next` がその版を使う |
| Supabase CLI 3 系 | コマンドの指定方法が変わり、本番への反映の手順も直す | [021](../021-supabase-cli-v3/) |
| `@types/node` のメジャー | 実行環境の Node.js に合わせる | Node.js のメジャーを上げるとき |

TypeScript 6.0 と ESLint 10 は据え置かない。どちらも[試して動いた](notes.md#eslint-10-と-typescript-60-を試した結果)。ESLint 10 は、対応範囲に含めていないプラグインが 2 つあり、入れると警告が出る。

## 採らなかった案

- **Renovate**: Node.js のメジャーや lockfile 全体も更新できる。GitHub App なら第三者に書き込み権限を渡すことになり、Actions で動かすなら運用が増える。最初の推奨だったが、理由だった「版が散らばっている」点は 020 でなくなる
- **CI で開発コンテナのイメージをビルドする**: Dockerfile に版を書かなくなり、更新 PR が Dockerfile を変えることはなくなる
- **GitHub Actions を先に手で上げる**: 有効にすれば Dependabot が PR を出す
