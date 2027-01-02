# 俺たちの雀歴

**Our Mahjong History**（`our-mahjong-history`）

麻雀仲間の **麻雀グループ** 単位で、麻雀大会と試合（半荘）の結果を記録・共有する Web アプリです。

対局記録専用です。アガリ役の点数計算や局ごとの入力には未対応です。

## 構成

| パス | 内容 |
|------|------|
| `web/` | Next.js（App Router） |
| `supabase/` | PostgreSQL・RLS・Auth の migration とテスト |
| `docs/` | 仕様・設計・開発の進め方 |

認証は Google / LINE と、メールに届くコード。データ API は Supabase（独自 REST は作りません）。本番は Vercel（コンテナ化しません）。

## ローカル開発

ホストに Node.js は置きません。コマンドは開発コンテナの中で動かします。

```bash
bash scripts/in-container.sh 'cd web && npm ci'   # supabase CLI もここで入る
bash scripts/in-container.sh 'supabase start'
cp web/.env.example web/.env.local   # supabase status の URL / anon キーを入れる
bash scripts/in-container.sh 'cd web && npm run dev'
```

http://localhost:3000

Cursor / VS Code なら **Reopen in Container** でも使えます。変更の検証は `bash scripts/check.sh web`（`db` / `e2e` / `all`）です。

環境の詳細は [docs/environment.md](docs/environment.md)、変更の進め方は [docs/development.md](docs/development.md) です。

## ドキュメント

- [docs/overview.md](docs/overview.md) — ドメイン
- [docs/status.md](docs/status.md) — 進捗
- [AGENTS.md](AGENTS.md) — 開発時の入口（AI エージェント向けルールの正）

## ライセンス

[MIT License](LICENSE)
