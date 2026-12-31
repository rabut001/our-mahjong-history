# 010 調査メモ

2026-12-31 に確認した。版の指定場所は [020](../020-single-version-source/)、脆弱性の件数は [019](../019-fix-npm-vulnerabilities/)、自動マージと Claude Code の制約は [024](../024-auto-merge-and-claude-fix/notes.md) に移した。

## CI で分からないこと

[development.md](../../development.md#見るところ) に移した。サーバー側の描画エラーは [009](../009-auth-form-ssr/) で起きた。PR 同士の組み合わせを確かめられないのは、`protect-main` が、最新の `main` に合わせてから CI を通すことまでは求めていないため。

## GitHub の現在の設定

| 項目 | 状態 |
|------|------|
| Dependabot alerts / security updates | どちらも有効（2026-12-31 に有効にした） |
| 自動マージ（リポジトリの設定） | 無効 |
| `protect-main` | PR 必須、承認 0、`db` / `web` / `e2e` 必須、bypass なし |
| Actions の既定のトークン権限 | 読み取りだけ |
| 使える Actions | 制限なし |
| Actions の秘密情報 | 登録なし |
| 公開範囲 | 公開 |

承認は 0 なので、CI に合格すればボットの PR も承認なしでマージできる。

## Vercel の環境変数

（2027-01-01 追記）[023](../023-staging-environment/) で前提が変わった。検証用の値を、Preview の `staging` ブランチだけに入れている。更新 PR では、これまでどおり Preview を作らない。今の設定は [tech-stack.md](../../tech-stack.md#環境変数)。

Supabase の 3 つの変数は **Production だけ**に入れる（[tech-stack.md](../../tech-stack.md#環境変数)）。2026-12-31 にユーザーが Dashboard で登録し直した。

- Preview に入れない。入れると、マージ前の更新 PR のビルド中に、新しいパッケージから値を読める。そのためプレビューは Supabase につながらない
- Production の値は、更新を `main` に入れた後の本番ビルドで、新しいパッケージから読める。公開直後の版を待つ日数（[kickoff.md](kickoff.md#決めたこと)）は、この危険を減らすためにも要る

## 公式文書で確認した制約

### Dependabot

- Dependabot の PR で動く処理は、既定で読み取り専用のトークンになり、Actions の秘密情報を読めない。今の CI は秘密情報を使っていないので、そのまま動く（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions)）
- npm で間接の依存を通常の更新の対象にはできない。脆弱性の更新では、lockfile にある間接の依存も対象になる
- 公開直後の版を待つ `cooldown` は、設定しなくても 3 日。脆弱性の更新には効かない。GitHub Actions でも使える（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)）
- セキュリティ更新には、dependency graph と Dependabot alerts を有効にする必要がある（[文書](https://docs.github.com/en/code-security/concepts/supply-chain-security/about-dependabot-security-updates)）
- 他の人やボットが PR にコミットを足すと、既定では Dependabot はその PR の rebase を止める（[文書](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/managing-pull-requests-for-dependency-updates)）

- `ignore` は、通常の更新と脆弱性の更新の両方に効く（[文書](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/controlling-dependencies-updated)）。`versions` と `update-types` の違いは書かれていない
- 確認の予定は Dependabot が自分で動かすもので、GitHub Actions の `schedule` ではない。Actions の方は、混雑時に遅れると[書かれている](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。Dependabot がどれだけ遅れるかは文書に見当たらない
- 既定のラベル（`dependencies` など）は、無ければ Dependabot が作る

## Dependabot を手元で動かした結果

文書に無い動きは、[dependabot-core](https://github.com/dependabot/dependabot-core) のソース（2026-12-29 の `fab0c91`）で調べ、公式の [Dependabot CLI](https://github.com/dependabot/cli) で確かめた。CLI は PR を作らず、作るはずの内容をファイルに書く。`dependabot.yml` をジョブの形に変換して、公開リポジトリの `main`（7e919ad）に対して流した。

- **`cooldown` は間接の依存にも効く。** 通常の更新では、npm に `--min-release-age=7` を付けて lockfile を作る。どの PR でも、変わった依存はすべて公開から 7 日以上たっていて、7 日以内に新しい版が出ていた `magic-string` は 1 つ前の版で止まった。`.npmrc` に `min-release-age` を書く必要はない
- **`ignore` の `versions` は脆弱性の更新も止め、`update-types` は止めない。** 架空の脆弱性を与えると、`versions` で止めた TypeScript は「すべて ignore されている」で終わり、`update-types` で止めた Supabase CLI は 3.0.0 への PR ができた
- **メジャーがあると、マイナーは届かない。** グループの `update-types` は、`ignore` で除いた後の最新版で判定される。`vitest` は 5 系への PR だけになり、4 系の更新はグループに入らない。`ignore` でメジャーを止めれば、マイナーは届く
- **グループの重なり。** 文書では最初に一致したものに入るが、実装はパターンの具体さも見る。片方の PR が開いたままのときの扱いも、実装の切り替え中に見える。重ならないように書いた
- `@types/react` と `@types/react-dom` は、互いに版を縛っていて 1 つずつでは上げられない。`react` と同じグループなら上がる
- `next` を上げる前のコミットに対して流し、`next` と `eslint-config-next` が同じ PR になることも確かめた

最初に届く見込みの PR（2026-12-31 時点）:

| PR | 内容 |
|----|------|
| 開発用 | Playwright、Prettier、Supabase CLI 2.122.1、Tailwind CSS、`eslint-config-prettier` |
| 本番用 | `@supabase/ssr`、`@supabase/supabase-js`、`react` 19.3.1 と型 |
| メジャー | ESLint 10、TypeScript 6.0、Vitest 5 が 1 件ずつ |
| GitHub Actions | `checkout` と `setup-node` を 4 から 7 へ |

## ESLint 10 と TypeScript 6.0 を試した結果

2026-12-31 に、`web/` をコンテナの一時フォルダに写して試した。`eslint-config-next` は 16.5.3、`typescript-eslint` は 8.79.0。

| 組み合わせ | `npm ci` | lint / 型検査 / Vitest |
|------------|----------|------------------------|
| TypeScript 6.0.3 | 警告なし | すべて合格 |
| ESLint 10.17.0 | 対応範囲の警告（ERESOLVE）。成功はする | すべて合格 |
| 両方 | 同上 | すべて合格 |

- 警告の元は `eslint-plugin-react` 7.37.5、`eslint-plugin-jsx-a11y` 6.10.2、`eslint-plugin-import` 2.32.0。どれも対応範囲が ESLint 9 まで
- 規則が黙って効かなくなっていないかも見た。違反をわざと置いたファイルで、ESLint 9 と 10 の指摘は同じ 15 件。有効な規則も同じ 87 個
- ビルドと E2E は、更新 PR の CI で合格した

## 最初の更新 PR で分かったこと

2026-12-31 に設定を `main` に入れ、届いた PR をすべてマージした。

- 決めた曜日を待たず、`main` に入れた 1 分後から届いた。分け方と据え置きは、手元の CLI の結果と同じ
- **CLI の更新で、手元と CI の DB の既定の権限が変わった。** Supabase CLI 2.116.0 から、本番より甘くなった。[026](../026-revoke-anon-execute/) で直した漏れは、この更新 PR の CI で見つかった
- **7 日待つことで、脆弱性のある版が入ることがある。** ESLint 10 と一緒に入った `minimatch` は、修正版が公開から 7 日たっておらず、脆弱性のある版が選ばれた。直後に脆弱性の更新 PR が届き、解消した
- 開発用の依存の、影響が小さい脆弱性は、GitHub が警告を自動で閉じる。その警告のための PR は届かない
- ほかの PR のマージで衝突すると、頼まなくても rebase されることがある
- `@supabase/supabase-js` 2.119.0 から、Supabase につながらないときの `signOut()` は、手元のセッションを消さずにエラーを返す。退会で Auth を消した後の `signOut()` は、これまでどおりセッションを消す
