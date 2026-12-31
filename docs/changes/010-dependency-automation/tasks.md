# 010 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。論点は [kickoff.md](kickoff.md)、事実は [notes.md](notes.md)。

1 段ずつ PR を分け、動くことを確かめてから次へ進む。

## 0 準備

- [ ] [009](../009-auth-form-ssr/) と [011](../011-withdraw-auth-delete/) が `main` に入っている
- [ ] [notes.md](notes.md) の版と脆弱性の件数を取り直す
- [ ] [kickoff.md](kickoff.md) の A〜G をユーザーと決め、結論を書く
- [ ] [notes.md の未確認](notes.md#未確認のこと) のうち、設計に効くものを確かめる。Vercel の設定はユーザーに見てもらう
- [ ] [status.md](../../status.md) の「次のアクション」をこのフォルダへ

## 1 今ある脆弱性を直す

- [ ] コンテナの中で `npm audit fix`。`--force` は使わない
- [ ] `bash scripts/check.sh web` と `e2e`。CI の合格後にマージ

## 2 自動更新の土台

- [ ] CI で開発コンテナのイメージをビルドする（Dockerfile の更新を確かめるため）
- [ ] 文書から版の数字を外す
- [ ] GitHub Actions を Node.js 20 の警告が出ない版へ上げる
- [ ] `@types/node` を Node.js の版に合わせる

## 3 更新 PR

- [ ] Dependabot alerts を有効にする（GitHub の設定。ユーザーの了承後）
- [ ] 選んだ道具の設定を足す。一緒に上げるものを束ねる（[notes の表](notes.md#版を指定している場所)）
- [ ] 複数のファイルにある版が、1 つの PR で同時に変わることを確かめる
- [ ] この段階では自動マージしない。何件か人がマージして様子を見る

## 4 自動マージ

- [ ] 合意した範囲だけ有効にする。方法は merge commit
- [ ] 対象外の更新が、自動でマージされないことを確かめる
- [ ] 本番で問題が出たときの戻し方を [development.md](../../development.md) に書く

## 5 Claude Code による修正

- [ ] 認証情報を登録する（ユーザーが行う。値をチャットやファイルに書かない）
- [ ] CI が失敗した更新 PR だけで動く処理を足す（[安全のために守ること](kickoff.md#安全のために守ること)）
- [ ] わざと失敗する更新で確かめる: 修正が push される、CI が動き直す、上限の回数で止まる、自動ではマージされない
- [ ] 触ってはいけないファイルを変えたとき、止まることを確かめる
- [ ] フォークの PR では動かないことを確かめる

## 6 完了

- [ ] [AGENTS.md](../../../AGENTS.md) の「コミット・push・PR の作成・マージは、ユーザーが明示的に依頼した場合のみ」に、この仕組みの例外を書く
- [ ] [development.md](../../development.md) と [tech-stack.md](../../tech-stack.md) に、運用と使う道具を書く
- [ ] 監査の再開時に、`docs/security/scope.md` へこの仕組みを加えることを [status.md](../../status.md) に残す
- [ ] この変更の状態を「完了」にする
