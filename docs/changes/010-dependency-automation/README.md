# 010 依存の自動更新

状態: **未着手**

## 目的

使っているソフトウェアの更新と脆弱性を自動で見つけ、更新 PR を作り、CI で確かめる。マージは人が決める。

```
週 1 回の確認 ─┐
               ├→ Dependabot が PR を作る → CI（db / web / e2e）
脆弱性の検知 ──┘     合格 → 人が確認してマージ → 本番へデプロイ（Vercel）
                     失敗 → マージできない。直す・次の版を待つ・閉じる
```

当初は 1 つの変更で、自動マージと Claude Code による修正までを扱う予定だった。大きいので 2026-12-31 に分けた。

| 変更 | 内容 |
|------|------|
| [019](../019-fix-npm-vulnerabilities/) | 今ある脆弱性を直す。**本件より前** |
| [020](../020-single-version-source/) | 版の指定を 1 か所に集める。**本件より前** |
| 010（本件） | Dependabot を有効にする |
| [021](../021-supabase-cli-v3/) | Supabase CLI を 3 系に上げる |
| [022](../022-held-updates-check/) | 据え置き中の版を点検する |
| [023](../023-staging-environment/) | 検証用の環境（依存の更新だけのためではない） |
| [024](../024-auto-merge-and-claude-fix/) | 自動マージと、CI が失敗したときの Claude Code による修正 |

進める順番は [status.md](../../status.md#予定)。

## 作業文書

- [kickoff.md](kickoff.md) — 決めたこと
- [notes.md](notes.md) — 現状、確認した制約、CI で分からないこと
- [tasks.md](tasks.md)

## やらないこと

- アプリの機能・見た目の変更
- 自動マージと、Claude Code による自動の修正（024）
- Node.js のメジャーの検知（022）。マイナーとパッチは、CI と Vercel では自動で上がる
- 本番 DB への migration の自動適用
- Postgres のメジャー更新（`supabase/config.toml` の `major_version`）
