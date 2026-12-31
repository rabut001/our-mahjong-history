# 017 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 仕様（実装より前）

- [x] 画面の操作で再現し、失敗する条件を [README](README.md#原因) に書く
- [x] 直す範囲と直し方を決める
- [x] test-cases.md / er.md
- [ ] tech-stack.md（アプリの PR）

## 2 実装

- [x] migration `20261231040000_delete_tournament_and_save_point_adjustments.sql`、pgTAP、PostgREST の通し
- [x] 生成型
- [ ] `deleteTournamentAction` と `saveAdjustmentsAction` を `supabase.rpc` に変える（アプリの PR）

## 3 確認

- [x] 直す前のアプリが、関数を足した DB で動く（DB だけを先に反映した状態）
- [ ] 画面（375px）: 大会の削除とポイントの補正が今までどおりできる
- [ ] 画面: 再現した 3 つの条件で、中途半端な状態が残らない
- [ ] `bash scripts/check.sh` の `web`、`db`、`e2e`（アプリの変更を含めて）

## 4 完了

- [ ] この変更の状態を「完了」にする
