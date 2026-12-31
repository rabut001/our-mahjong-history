# 013 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 実装

- [x] `scripts/docs-only.sh`: 2 つの commit の差がドキュメントだけかを判定する
- [x] `ci.yml`: `changes` job を足し、`db` / `web` / `e2e` を条件付きにする
- [x] `web/vercel.json`: `ignoreCommand` と `git.deploymentEnabled`
- [x] tech-stack.md、development.md、AGENTS.md

## 2 確認

- [x] 過去の PR で判定が正しい（ドキュメントだけ / コードあり）。比較できないときは「ドキュメントだけではない」になる
- [x] `ignoreCommand` が、`web/` の変更あり・なし・比較できないときに正しい終了コードを返す
- [x] この変更の PR で CI がすべて動き、プレビューが作られない
- [x] Vercel の Environment Variables で「Enable access to System Environment Variables」が有効（ユーザー。無効なら毎回デプロイされるだけで、害はない）

## 3 マージ後

- [x] この変更のマージで、本番デプロイが動く
- [ ] 最初のドキュメント PR で、`db` / `web` / `e2e` が飛ばされ、マージできる。マージ後の本番デプロイも飛ばされる
- [ ] この変更の状態を「完了」にする
