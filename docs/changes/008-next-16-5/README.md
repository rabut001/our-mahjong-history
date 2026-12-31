# 008 Next.js を 16.5.3 に更新

状態: **完了**

## 目的

`next/font/google` を使うビルドが時々失敗する問題を直す。`main` の CI（`e2e` job の Build）で 2026-12-30 に発生した。

## 原因

- Google Fonts は、フォントの URL をときどき別の形式（`/s/….woff2` ではなく `/l/font?kit=…&skey=…`）で返す
- Next.js 16.3.1 はこの形式を読めず、`next/font/google queries have exactly one entry` でビルドが止まる
- 本家の報告は [vercel/next.js#99114](https://github.com/vercel/next.js/issues/99114)。16.4.3 で修正済み

## 決定

- フォントは Noto Sans JP（`next/font/google`）のまま。見た目は変えない
- `next` と `eslint-config-next` を 16.5.3 に上げる。16.5.2 のセキュリティ修正も入る
- 更新後もビルド中に Google へ通信する。通信そのものの失敗が続くときは、フォントを npm で管理する方式（Fontsource）を検討する

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- フォントや見た目の変更
- Next.js 以外の依存の更新
- DB / RLS の変更
