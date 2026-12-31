# 018 Next.js が `web/AGENTS.md` を作らないようにする

状態: **完了**

## 目的

`next dev` を起動するたびに `web/AGENTS.md` が作られる。AI 向けの共通ルールの正はリポジトリ直下の `AGENTS.md` だけなので、作らせない。

## 原因

Next.js 16.5.0 から、更新のお知らせに従うよう AI に伝える文を、`next dev` が `AGENTS.md` に書く。設定は `experimental.agentUpgrade` で、既定で有効。[008](../008-next-16-5/) で 16.5.3 に上げてから起きている。`agentRules: false` が止めるのは、別の文だけ。

## 決定

| 対象 | 決定 |
|------|------|
| 設定 | `web/next.config.ts` に `experimental: { agentUpgrade: false }` を足す |
| お知らせ | 一緒に止まる。`next dev` と `next build` が、入っている Next.js の脆弱性を知らせる表示。ファイルだけを止める設定は無い |
| 代わり | 脆弱性は [010](../010-dependency-automation/) で、Next.js 以外の依存も含めて見つける |

お知らせを残さない理由は、もう 1 つある。AI が `next dev` や `next build` を実行したときにお知らせがあると、最初の 1 回はコマンドが止まる。010 の Claude Code による修正の邪魔になる。

採らなかった案:

- `web/AGENTS.md` を `.gitignore` に入れる: ファイルは作られ続け、AI が読む。コマンドが止まることも変わらない

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- Dependabot alerts の有効化（[010 の作業](../010-dependency-automation/tasks.md#3-更新-pr)）
