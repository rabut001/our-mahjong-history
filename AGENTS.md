# AI エージェント向けガイド

**俺たちの雀歴**の開発支援時の入口ドキュメント。AI 向けの共通ルールの正は本ファイルだけ。新規セッションではまず本ファイルを読み、[作業に関わる文書](#読む文書)だけを参照すること。

## プロジェクト名称

| 用途 | 名称 | 例 |
|------|------|-----|
| 日本語（UI・ドキュメント） | **俺たちの雀歴** | 画面タイトル、`<title>`、説明文 |
| 英語（開発用識別子） | **Our Mahjong History** | リポジトリ名、`package.json` の `name`、コード内定数 |

英語名の kebab-case: `our-mahjong-history`。

## プロジェクト概要（要約）

麻雀仲間の **麻雀グループ** 単位で、**麻雀大会** と **試合（半荘）** の記録を管理する Web アプリ「俺たちの雀歴」。複数ユーザーが所属する麻雀グループのデータを共有する。本番で稼働中で、以降の開発は [docs/changes/](docs/changes/) で 1 件ずつ進める。

```
麻雀グループ → 麻雀大会（複数） → 試合 / 半荘（複数）
```

## 禁止事項（厳守）

本アプリは **対局記録専用** である。麻雀には賭け事のイメージがあるが、**賭け麻雀・金銭のやり取りは扱わない**。賭博は法律に違反する犯罪である。

- 扱う値は **点数**（持ち点）、**基本ポイント**、**ポイント**（ウマ・レート等を加味した得点）のみ
- **金額・通貨・精算・支払い・賭け金** は対象外。円換算もしない
- UI・コード・ドキュメント・説明・提案に「金額」「賭け」「精算」「支払い」「円」などの語を使わない
- 「レート」はポイント計算の係数であり、円単価・賭け金単価ではない

## 読む文書

本ファイルと [docs/status.md](docs/status.md)（現在の状態・次のアクション）は必ず読む。ほかは、作業に関わるものだけを読む。

| 作業 | 読む文書 |
|------|----------|
| 変更を始める・終える | [docs/development.md](docs/development.md)（進め方・検証・本番への反映）、[docs/changes/README.md](docs/changes/README.md)（書式と一覧） |
| 機能や仕様を考える | [docs/overview.md](docs/overview.md)（用語・保存と計算・機能の範囲・権限） |
| 画面を変える | [docs/ui/README.md](docs/ui/README.md)（共通）と、変える画面のファイル |
| 画面を足す・消す、画面の流れを変える | 上に加えて [docs/e2e-cases.md](docs/e2e-cases.md)（画面とルートの一覧、E2E のケース） |
| ポイント計算を変える | [docs/calc-cases.md](docs/calc-cases.md)（式とケース） |
| DB・RLS・関数を変える | [docs/er.md](docs/er.md)（表・制約・RLS・関数）、[docs/test-cases.md](docs/test-cases.md)（DB テストのケース） |
| ログイン・登録・OAuth を変える | [docs/auth.md](docs/auth.md)、[docs/ui/auth.md](docs/ui/auth.md) |
| コードの構成・テスト・CI・デプロイ・鍵・ログを変える | [docs/tech-stack.md](docs/tech-stack.md) |
| 開発環境を作る・直す、スマホで確かめる | [docs/environment.md](docs/environment.md) |

次の 2 つは過去の記録で、開発の参照には使わない。検索の対象からも外し、書き換えない。

- `docs/archive/`: 当初の開発（Phase 0〜5）の管理文書
- `chat-exports/`: 過去の会話の個人保管用

## 文書の書き方

- 内容が変わったら、同じ変更の中で文書も直す。`test-cases.md` / `calc-cases.md` / `e2e-cases.md` のケースは、実装より前に直す
- 1 つの事実は 1 か所にだけ書き、ほかからはリンクする
- コードを見れば分かることは書かない。書くのは、決めたこと、その理由、採らなかった案
- 新しい文書を作ったら、上の表に足す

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
8. **開発スタイル**: 小さく区切って確認しながら進める。1 変更 = 1 フォルダ
9. **スコープ管理**: 依頼のない機能は足さない。機能の追加は都度検討し、`docs/changes/` で合意してから着手する
10. **開発実行環境**: ホストで Node / npm を実行しない。コンテナの中で動かす（[コマンドの実行](#コマンドの実行)）
11. **データアクセス**: 独自 REST は作らない。読み取りは RSC→Supabase、更新は Server Action 内の Supabase 呼び出し
12. **DB 変更**: migration SQL として管理する

## 作業指針

- 麻雀グループの表名・パス・カラムは `community` のまま（`communities` / `community_id`）。英語識別子は変えない
- 変更は [docs/development.md](docs/development.md#変更の進め方) の手順で進める
- コミット・push・PR の作成・マージは、ユーザーが明示的に依頼した場合のみ行う。例外は Dependabot が自動で作る[更新 PR](docs/development.md#依存の更新-pr) の作成だけで、マージにはやはり依頼が要る
- PR は、文書も含めて完了の状態にしてから 1 つ出す。完了を記録するためだけの PR は作らない（[手順と例外](docs/development.md#pr-は完了の状態で出す)）
- `main` へ直接コミット・push しない（GitHub のルールで禁止）。`main` から作業ブランチを切り、PR 経由で入れる
- PR は CI（`db` / `web` / `e2e`）がすべて通ってからマージする。ドキュメントだけの変更では自動で飛ばされ、合格として扱われる。方法は merge commit

## コマンドの実行

ホストからは次のスクリプトを使う。コンテナが止まっていれば起動する。コンテナの中でも同じ書き方で動く。

```bash
bash scripts/in-container.sh 'cd web && npm run dev'
bash scripts/in-container.sh 'supabase start'
```

`docker compose exec app supabase …` と直接呼ばない（ホスト実パスを渡すラッパーを通らない）。環境の詳細は [docs/environment.md](docs/environment.md)。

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
