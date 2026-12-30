# web

「俺たちの雀歴」の Next.js アプリ本体。

ホストで `npm` / `node` を実行しない。リポジトリルートから、開発コンテナの中で動かす。

```bash
bash scripts/in-container.sh 'cd web && npm run dev'
bash scripts/check.sh web
```

- 環境の作り方: [docs/development.md](../docs/development.md#ローカル開発環境)
- 構成と層の決まり: [docs/tech-stack.md](../docs/tech-stack.md#ディレクトリ構成)
- 環境変数: [.env.example](.env.example) を `.env.local` にコピーして埋める
