# 019 今ある npm の脆弱性を直す

状態: **未着手**

## 目的

`npm audit` が出す脆弱性を 0 件にする。自動更新（[010](../010-dependency-automation/)）を入れる前に、今ある分をまとめて片付け、初日に PR が大量に届かないようにする。

## 現状

2026-12-31 時点で 16 件（重大 2 / 高 4 / 中 10）。本番で使う依存は `source-map-js` の 1 件だけで、残りは開発用。直接指定しているのは `vitest` だけで、残りは間接の依存。

| 重大度 | パッケージ |
|--------|------------|
| 重大 | `cross-spawn`、`vite` |
| 高 | `source-map-js`（**本番**）、`brace-expansion`、`js-yaml`、`zod` |
| 中 | `vitest`、`@vitest/mocker`、`minimatch`、`semver`、`typescript-eslint` と `@typescript-eslint/*`（5 件） |

件数は日々変わるので、着手時に取り直す。

## 決定

| 対象 | 決定 |
|------|------|
| 直し方 | `npm audit fix`。コピーで試し、0 件になること、`package.json` は変わらず lockfile だけが変わることを確かめた。更新後のテストはまだ実行していない |
| `--force` | 使わない。メジャー更新まで入れてしまう |

## 作業文書

- [tasks.md](tasks.md)

## やらないこと

- 脆弱性と関係のない更新（[010](../010-dependency-automation/) に任せる）
