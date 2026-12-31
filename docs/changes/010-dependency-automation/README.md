# 010 依存の自動更新と脆弱性対応

状態: **未着手**（調査まで完了。設計の合意と実装は別セッションで行う）

## 目的

使っているソフトウェアの更新と脆弱性を自動で見つけ、更新 PR を作り、CI で確かめて取り込む。CI が失敗したら Claude Code に修正させる。

```
更新・脆弱性を検知 → 更新 PR → CI（db / web / e2e）
  合格 → main へマージ → 本番へデプロイ（Vercel）
  失敗 → Claude Code が修正 → CI をやり直す
```

対象は npm の依存だけでなく、Node.js、Supabase CLI、Playwright、GitHub Actions も含む。

## 作業文書

- [kickoff.md](kickoff.md) — 決まっていること、決めること、推奨案
- [notes.md](notes.md) — 現状、脆弱性の一覧、確認した制約、未確認のこと
- [tasks.md](tasks.md)

## 順番

[009](../009-auth-form-ssr/) → [011](../011-withdraw-auth-delete/) → 本件 → セキュリティ監査（`docs/security-audit`）。同じフォルダでの並行作業はしない。

## やらないこと

- アプリの機能・見た目の変更
- 本番 DB への migration の自動適用
- Postgres のメジャー更新（`supabase/config.toml` の `major_version`）
- セキュリティ監査そのもの。ただし、作った仕組みは監査の対象に加える
