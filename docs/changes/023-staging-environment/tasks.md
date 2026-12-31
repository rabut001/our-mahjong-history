# 023 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。論点は [kickoff.md](kickoff.md)。

A〜G を決めたら、2 以降を書き直す。

## 0 準備

- [ ] [021](../021-supabase-cli-v3/) が `main` に入っている
- [ ] [未確認のこと](kickoff.md#未確認のこと) を確かめる。Supabase と Vercel の設定はユーザーに見てもらう
- [ ] [決めること](kickoff.md#決めること着手時にユーザーに確認する) の A〜G をユーザーと決め、結論を書く

## 1 検証用の Supabase

- [ ] プロジェクトを作る（ユーザー）
- [ ] migration を反映し、本番と同じ状態になることを確かめる。権限は、本番と同じ検査（[`check-grants.sh`](../../tech-stack.md#db-の静的検査)）を検証用にも実行する
- [ ] 認証を設定する。Google / LINE の戻り先、Preview の URL（ユーザー。シークレットをチャットやファイルに書かない）

## 2 Vercel の Preview

- [ ] Preview の環境変数に、検証用の値を入れる（ユーザー）
- [ ] `web/vercel.json` で Preview を作る条件を変える
- [ ] 見られる人の設定

## 3 確認

- [ ] Preview から検証用の DB につながり、本番の DB には何も書かれない
- [ ] Google / LINE のログイン、パスワード再設定、退会が Preview でできる
- [ ] スマホの実機で開ける

## 4 文書と完了

- [ ] development.md: 検証の手順、検証用と本番への migration の反映、例外の廃止
- [ ] tech-stack.md（デプロイ、環境変数）、auth.md（戻り先）
- [ ] [010 の notes](../010-dependency-automation/notes.md#vercel-の環境変数) の、Preview に環境変数を入れない前提が変わったことを確かめる
- [ ] この変更の状態を「完了」にする
