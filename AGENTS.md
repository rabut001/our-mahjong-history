# AI エージェント向けガイド

**俺たちの雀歴**の開発支援時の入口ドキュメント。AI 向けの共通ルールの正は本ファイルだけ。新規セッションではまず本ファイルを読み、必要に応じてリンク先を参照すること。

## プロジェクト名称

| 用途 | 名称 | 例 |
|------|------|-----|
| 日本語（UI・ドキュメント） | **俺たちの雀歴** | 画面タイトル、`<title>`、説明文 |
| 英語（開発用識別子） | **Our Mahjong History** | リポジトリ名、`package.json` の `name`、コード内定数 |

英語名の kebab-case: `our-mahjong-history`。詳細は [docs/tech-stack.md](docs/tech-stack.md#プロジェクト名称) を参照。

## プロジェクト概要（要約）

麻雀仲間の **麻雀グループ** 単位で、**麻雀大会** と **試合（半荘）** の記録を管理する Web アプリ「俺たちの雀歴」。複数ユーザーが所属する麻雀グループのデータを共有する。MVP は対局記録の登録・一覧・編集。

```
麻雀グループ → 麻雀大会（複数） → 試合 / 半荘（複数）
```

## 禁止事項（厳守）

本アプリは **対局記録専用** である。麻雀には賭け事のイメージがあるが、**賭け麻雀・金銭のやり取りは扱わない**。賭博は法律に違反する犯罪である。

- 扱う値は **点数**（持ち点）、**基本ポイント**、**ポイント**（ウマ・レート等を加味した得点）のみ
- **金額・通貨・精算・支払い・賭け金** は対象外。円換算もしない
- UI・コード・ドキュメント・説明・提案に「金額」「賭け」「精算」「支払い」「円」などの語を使わない
- 「レート」はポイント計算の係数であり、円単価・賭け金単価ではない

## 読む順序

1. 本ファイル（AGENTS.md）— 全体像と最重要ルール
2. [docs/status.md](docs/status.md) — **現在のフェーズ・次のアクション**
3. [docs/overview.md](docs/overview.md) — アプリ要件・ドメインモデル・用語定義
4. [docs/development.md](docs/development.md) — 開発フェーズの定義・進め方・開発環境
5. [docs/tech-stack.md](docs/tech-stack.md) — 言語・プラットフォーム・技術選定

`chat-exports/` は過去の会話の個人保管用。開発の参照には使わない。検索の対象からも外し、書き換えない。

## ドキュメント一覧

「更新する」は、その内容が変わったときに同じ作業の中で直すという意味。

| 用途 | ファイル | 更新する |
|------|----------|----------|
| **進捗・現在フェーズ** | [docs/status.md](docs/status.md) | フェーズや作業が進んだとき |
| アプリ概要・ドメイン・MVP 範囲 | [docs/overview.md](docs/overview.md) | ドメインや用語が変わったとき |
| ER（属性・制約・Mermaid） | [docs/er.md](docs/er.md) | 属性・制約が変わったとき |
| 開発フェーズの定義・進め方・開発環境 | [docs/development.md](docs/development.md) | 進め方や開発環境が変わったとき |
| 技術スタック・言語・プラットフォーム | [docs/tech-stack.md](docs/tech-stack.md) | 技術選定が変わったとき |
| 具体タスク（Phase 0〜5） | [docs/tasks.md](docs/tasks.md) | しない（完了記録。追記しない） |
| MVP 後の修正・改善 | [docs/changes/](docs/changes/) | 1 変更 = 1 フォルダ（`<NNN-slug>/`） |
| DB / RLS テストケースの正 | [docs/test-cases.md](docs/test-cases.md) | DB テストケースが変わるとき（実装より前） |
| ポイント計算ケースの正 | [docs/calc-cases.md](docs/calc-cases.md) | 計算ケースが変わるとき（実装より前） |
| 画面 E2E テストケースの正 | [docs/e2e-cases.md](docs/e2e-cases.md) | E2E ケースが変わるとき。権限行列の代替にしない |
| UI 仕様（画面・部品・トークン） | [docs/ui-spec.md](docs/ui-spec.md) | UI が変わったとき |

## スタック

- アプリ本体は `web/`。Next.js（App Router）、TypeScript、Tailwind CSS
- Supabase（PostgreSQL + Auth + RLS）。migration とテストは `supabase/`
- 本番は Vercel + Supabase Cloud（コンテナ化しない）

## 最重要ルール（要約）

1. **賭け事・金額は扱わない**: 上の [禁止事項](#禁止事項厳守) を守る
2. **UI 言語**: 日本語のみ
3. **名称の使い分け**: UI 表記は「俺たちの雀歴」、コード識別子は `our-mahjong-history` / Our Mahjong History
4. **モバイルファースト**: スマホ利用を主とする。PC 表示は妥協可
5. **ドメイン用語**: 「点数」= 半荘終了時の持ち点（素点）、「基本ポイント」= 点数にオカのみを反映したポイント、「ポイント」= ウマ・トビ・レート等を加味した合計（混同しない）
6. **記録単位**: 局単位は不要。試合（半荘）単位のみ
7. **セキュリティ**: Supabase RLS を必ず使用。麻雀グループのメンバーのみデータにアクセス可能。検証は本物の Postgres に対する自動テスト（pgTAP。`supabase test db`）。画面やクライアントのモックでは権限を担保しない
8. **開発スタイル**: 小さく区切って確認しながら進める（1 機能 = 1 セッション推奨）
9. **スコープ管理**: MVP 外（写真、統計、PC 最適化等。Phase 6）は明示的に依頼されるまで着手しない
10. **開発実行環境**: ホストで Node / npm を実行しない。コンテナの中で動かす（[コマンドの実行](#コマンドの実行)）
11. **データアクセス**: 独自 REST は作らない。読み取りは RSC→Supabase、更新は Server Action 内の Supabase 呼び出し
12. **DB 変更**: migration SQL として管理する

## 作業指針

- 実装前に [docs/overview.md](docs/overview.md) でドメインを確認する。DB / migration は [docs/er.md](docs/er.md)
- 麻雀グループの表名・パス・カラムは `community` のまま（`communities` / `community_id`）。英語識別子は変えない
- フェーズを飛ばさず、[docs/development.md](docs/development.md) の順序に従う
- Phase 0〜5 のあとの具体タスクは [docs/changes/](docs/changes/)。Phase 6 とは混ぜない
- コミット・push・PR の作成・マージは、ユーザーが明示的に依頼した場合のみ行う
- `main` へ直接コミット・push しない（GitHub のルールで禁止）。`main` から作業ブランチを切り、PR 経由で入れる
- PR は CI（`db` / `web` / `e2e`）がすべて通ってからマージする。ドキュメントだけの変更では自動で飛ばされ、合格として扱われる。方法は merge commit

## コマンドの実行

ホストからは次のスクリプトを使う。コンテナが止まっていれば起動する。コンテナの中でも同じ書き方で動く。

```bash
bash scripts/in-container.sh 'cd web && npm run dev'
bash scripts/in-container.sh 'supabase start'
```

`docker compose exec app supabase …` と直接呼ばない（ホスト実パスを渡すラッパーを通らない）。環境の詳細は [docs/development.md](docs/development.md#ローカル開発環境)。

## 完了条件

変更した範囲の検証が通ってから完了とする。通らない、または実行できなかったときは、そのまま報告する。

| 変更した範囲 | コマンド |
|--------------|----------|
| `web/` | `bash scripts/check.sh web` |
| `supabase/` | `bash scripts/check.sh db`（先に `supabase start`） |
| 画面の流れ・認証 | `bash scripts/check.sh e2e`（先に `supabase start`。ローカル DB にテスト用の行が残る） |

## AI ツールごとの置き場所

一度に使う AI は 1 つ。切り替えることはあるが、併用はしない。

| 種類 | 置き場所 |
|------|----------|
| 共通ルール | 本ファイル。ツール別のルールファイル（`.cursor/rules/`、`CLAUDE.md` 等）に同じ内容を書かない |
| 共通スキル | `.agents/skills/`。Claude Code 用に `.claude/skills/` からシンボリックリンクを張る |
| 会話の書き出し | ログの形式がツールごとに違うため個別に持つ。Cursor は `.cursor/skills/export-chat/`、Claude Code は `.claude/skills/export-chat-claude/`。別の AI に切り替えるときは、その AI 用を新しく作る |
