# 010 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。決定は [kickoff.md](kickoff.md)、事実は [notes.md](notes.md)。

## 0 準備

- [ ] [019](../019-fix-npm-vulnerabilities/) と [020](../020-single-version-source/) が `main` に入っている
- [ ] [kickoff.md の据え置くもの](kickoff.md#据え置くもの) を最新の版で見直す。ESLint 10 と TypeScript 6.0 は、一時フォルダで入れて lint と型検査を試す

## 1 設定

- [ ] `.github/dependabot.yml`: 対象、頻度、待つ日数、PR の分け方、据え置き（理由と解除の条件をコメントで書く）
- [ ] 確認する曜日を決める（ユーザー）
- [ ] 据え置くものを [status.md](../../status.md#予定) に載せる

## 2 文書

- [ ] [development.md](../../development.md): 更新 PR の扱い方（見るところ、1 件ずつ入れて次を rebase すること、失敗したとき、見送るとき、本番で問題が出たときの戻し方）
- [ ] [tech-stack.md](../../tech-stack.md): 使う道具と対象
- [ ] [AGENTS.md](../../../AGENTS.md): PR の作成の決まりに、Dependabot が作る PR の例外を書く

## 3 更新 PR

- [ ] GitHub の設定で Dependabot alerts と security updates を有効にする（ユーザーの了承後）
- [ ] この変更の状態を「作業中」のまま PR を出し、マージする（設定は `main` に入ってから動くため。[例外](../../development.md#pr-は完了の状態で出す)）

## 4 マージ後の確認

- [ ] 最初の更新 PR が、決めた分け方で届く。据え置いたものは届かない
- [ ] 更新 PR で `db` / `web` / `e2e` が動く。Supabase CLI の更新では、新しい版で検証されている
- [ ] 1 件マージし、本番へデプロイされる
- [ ] この変更の状態を「完了」にする
