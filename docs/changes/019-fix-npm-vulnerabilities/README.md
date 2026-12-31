# 019 今ある npm の脆弱性を直す

状態: **完了**

## 目的

`npm audit` が出す脆弱性を 0 件にする。自動更新（[010](../010-dependency-automation/)）を入れる前に、今ある分をまとめて片付け、初日に PR が大量に届かないようにする。

## 現状

着手時（2026-12-31）は 16 件（重大 2 / 高 4 / 中 10）。本番で使う依存は `source-map-js` の 1 件だけで、残りは開発用。直接指定しているのは `vitest` だけで、残りは間接の依存。

| 重大度 | パッケージ |
|--------|------------|
| 重大 | `cross-spawn`、`vite` |
| 高 | `source-map-js`（**本番**）、`brace-expansion`、`js-yaml`、`zod` |
| 中 | `vitest`、`@vitest/mocker`、`minimatch`、`semver`、`typescript-eslint` と `@typescript-eslint/*`（5 件） |

`npm audit fix` の後は 0 件。残ったものはない。

## 決定

| 対象 | 決定 |
|------|------|
| 直し方 | `npm audit fix`。変わったのは `web/package-lock.json` だけで、`package.json` は変わらない。本番の依存で版が変わったのは `source-map-js`（1.2.1 → 1.3.0）と `nanoid`（3.3.18 → 3.3.20） |
| `--force` | 使わない。メジャー更新まで入れてしまう |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 脆弱性と関係のない更新（[010](../010-dependency-automation/) に任せる）
