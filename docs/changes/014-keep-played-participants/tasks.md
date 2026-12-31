# 014 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 仕様（実装より前）

- [x] overview.md / er.md / test-cases.md / ui-spec.md

## 2 実装

- [x] migration: ON DELETE RESTRICT に戻す。pgTAP（C-participants-08 / C-fk-01）
- [x] 試合に出ている人の「外す」を無効にし、理由を出す
- [x] 外せなかったときは、行を元に戻して理由を出す

## 3 確認

- [x] 画面: 試合に出ている人は外せない。出ていない人は外せる。古い画面から押しても試合結果が残る
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 4 完了

- [ ] PR。CI の合格後にマージ
- [ ] 本番に migration を反映する（[手順](../../development.md#本番への-migration-の反映)）
- [ ] この変更の状態を「完了」にする
