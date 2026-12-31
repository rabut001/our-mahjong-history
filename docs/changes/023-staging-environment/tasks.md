# 023 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。結論と理由は [kickoff.md](kickoff.md)。

（ユーザー）は Dashboard での作業。シークレットはチャットやファイルに書かず、Dashboard から Dashboard へ直接貼る。スクリーンショットには鍵を写さない。

## 0 準備

- [x] [021](../021-supabase-cli-v3/) が `main` に入っている
- [x] 制約を公式文書で確かめる（[結果](kickoff.md#確認した制約)）
- [x] A〜G の結論を書く
- [x] [進め方の中で決めたこと](kickoff.md#進め方の中で決めたこと)と[確かめる内容](../../development.md#検証用の環境で確かめる)をユーザーに見せる

## 1 検証用の Supabase

- [x] プロジェクトを作る（ユーザー）。Tokyo、名前は `our-mahjong-history-staging`
- [x] 本番のリンクを変えずに、検証用だけを相手にするスクリプト。`main` の状態への作り直し、テスト用のデータ、migration の反映
- [x] テスト用のデータ。すべての表に行がある。表を足して忘れたら CI で落ちるように、pgTAP のケース（M-14）にする
- [x] 相手が本番のときは必ず止まることを、CLI を呼ばない形で確かめる
- [x] `check-grants.sh` で、本番以外のプロジェクトを指定できるようにする
- [x] migration を反映し、権限が一覧と一致することを確かめる
- [x] 作り直しを実際に行い、残るものが無いことを確かめる
- [x] [DB の変更の流れ](../../development.md#db-の変更を確かめる流れ)を、試しの migration で 1 回通す。列の追加が成功することと、データがあると失敗する migration（既定値の無い `NOT NULL` の列など）が見つかること。試しの migration はコミットに残さない

## 2 ログイン

- [x] Google: 検証用のプロジェクトとクライアントを作り、Supabase に入れる（ユーザー）
- [x] LINE: 検証用のチャネルを作り、Supabase に入れる（ユーザー）
- [x] SMTP を入れる（ユーザー）。本番と同じサーバーとアカウント
- [x] Site URL と Redirect URLs を入れる（ユーザー）
- [x] 本番と違ってはいけない項目を見比べる（[一覧](../../auth.md#本番と検証用の設定を揃える)）

## 3 Vercel の Preview

- [x] Preview の `staging` ブランチだけに、検証用の値を 3 つ入れる（ユーザー）。Production の値は変えない
- [x] 保護が効いていることを見る。ログインしていないと、Vercel のログインへ移る
- [x] `web/vercel.json` で `staging` のデプロイを許す
- [x] `staging` に写す（ユーザーの了承を得てから）

## 4 確認

- [x] Preview の接続先が検証用で、本番の DB には何も書かれない
- [x] メール・Google・LINE のログイン、パスワード再設定、退会、主な画面
- [x] 保護をかけたまま、ログインとメールのリンクから戻れる。ログインしていない人には開けない
- [x] スマホの実機で開ける
- [ ] `staging` 以外のブランチでは、Preview が作られない（PR のブランチを push したときに見る）

## 5 文書と完了

- [x] development.md: 検証の手順、DB の変更を確かめる流れ、検証用と本番への migration の反映、作り直し方、「PR は完了の状態で出す」の例外の見直し
- [x] tech-stack.md（デプロイ、環境変数）、auth.md（戻り先、本番の SMTP の記述）
- [x] [010 の notes](../010-dependency-automation/notes.md#vercel-の環境変数) の、Preview に環境変数を入れない前提が変わったこと
- [x] 確認: `bash scripts/check.sh web` と `db`、文書のリンク
- [x] この変更の状態を「完了」にし、status.md を進める
