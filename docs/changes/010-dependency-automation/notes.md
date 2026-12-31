# 010 調査メモ

2026-12-31 に確認した。版の指定場所は [020](../020-single-version-source/)、脆弱性の件数は [019](../019-fix-npm-vulnerabilities/)、自動マージと Claude Code の制約は [024](../024-auto-merge-and-claude-fix/notes.md) に移した。

## CI で分からないこと

合格しても、次は確かめられていない。

- **開発コンテナ**: CI は Dockerfile をビルドしない。Node.js や Playwright の更新でコンテナを作り直せなくなっても、合格する
- **Google / LINE のログイン**、パスワード再設定メールの送信、退会: E2E の対象外（[e2e-cases.md](../../e2e-cases.md)）
- **サーバー側の描画エラー**: ブラウザで描画し直すと合格する（[009](../009-auth-form-ssr/) の例）
- **PR 同士の組み合わせ**: `protect-main` は、最新の `main` に合わせてから CI を通すことまでは求めていない。別々に合格した 2 つの PR を続けて入れると壊れることがある

## GitHub の現在の設定

| 項目 | 状態 |
|------|------|
| Dependabot alerts / security updates | どちらも無効 |
| 自動マージ（リポジトリの設定） | 無効 |
| `protect-main` | PR 必須、承認 0、`db` / `web` / `e2e` 必須、bypass なし |
| Actions の既定のトークン権限 | 読み取りだけ |
| 使える Actions | 制限なし |
| Actions の秘密情報 | 登録なし |
| 公開範囲 | 公開 |

承認は 0 なので、CI に合格すればボットの PR も承認なしでマージできる。

## Vercel の環境変数

Supabase の 3 つの変数は **Production だけ**に入れる（[tech-stack.md](../../tech-stack.md#環境変数)）。2026-12-31 にユーザーが Dashboard で登録し直した。

- Preview に入れない。入れると、マージ前の更新 PR のビルド中に、新しいパッケージから値を読める。そのためプレビューは Supabase につながらない
- Production の値は、更新を `main` に入れた後の本番ビルドで、新しいパッケージから読める。公開直後の版を待つ日数（[kickoff.md](kickoff.md#決めたこと)）は、この危険を減らすためにも要る

## 公式文書で確認した制約

### Dependabot

- Dependabot の PR で動く処理は、既定で読み取り専用のトークンになり、Actions の秘密情報を読めない。今の CI は秘密情報を使っていないので、そのまま動く（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/troubleshoot-dependabot/dependabot-on-actions)）
- npm で間接の依存を通常の更新の対象にはできない。脆弱性の更新では、lockfile にある間接の依存も対象になる
- 公開直後の版を待つ `cooldown` は、設定しなくても 3 日。脆弱性の更新には効かない（[文書](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)）
- セキュリティ更新には、dependency graph と Dependabot alerts を有効にする必要がある（[文書](https://docs.github.com/en/code-security/concepts/supply-chain-security/about-dependabot-security-updates)）
- 他の人やボットが PR にコミットを足すと、既定では Dependabot はその PR の rebase を止める（[文書](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/managing-pull-requests-for-dependency-updates)）

## 未確認のこと

- 待つ日数が、更新に伴って一緒に上がる間接の依存にも効くか。効かない場合は、npm の `min-release-age` を併用できるかを調べる
- `ignore` に書いた版の範囲が、脆弱性の更新も止めるか。止めるなら、据え置き中に脆弱性が出たときは手で直す
