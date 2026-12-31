# 022 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

- [x] [010](../010-dependency-automation/) が `main` に入っている
- [x] README の未確認の 2 件を確かめる（結果は [README](README.md#分かっていること)）
- [x] 据え置きの一覧を 1 か所にする。`dependabot.yml` のコメントをスクリプトが読み、書き忘れは CI で見つける
- [x] 点検のスクリプト（`scripts/held-updates/`）。手元でも実行できる
- [x] 週 1 回のワークフロー。Issue が無ければ作り、あれば直す。同じ内容を毎週は通知しない
- [x] 確認: 対応していない版では通知しない。対応している版では通知する。調べられなかったときは、対応済みとせず失敗にする
- [x] status.md の「予定」にある据え置きの記述を、Issue へのリンクに変える
- [x] development.md: 通知が来たときの進め方
- [x] tech-stack.md: 点検の仕組み

## マージ後の確認

ワークフローは `main` に入るまで動かせない。`main` に入れたら、Actions の画面か `gh workflow run held-updates.yml` で動かす。

- [ ] 1 回目: `check` と `report` が合格し、ラベルと Issue が 1 つできる。Node.js 26 に上げられることが載り、ユーザーに通知が届く
- [ ] 2 回目: 同じ Issue が書き直され、コメントは増えない
- [ ] status.md と development.md のリンクから Issue が開き、Issue のリンクから development.md の見出しへ飛べる
- [ ] 決めた曜日に、自動で動く
- [ ] この変更の状態を「完了」にする
