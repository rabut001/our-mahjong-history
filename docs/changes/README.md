# 変更

修正・改善・機能の追加は、すべてここで管理する。進め方は [development.md](../development.md#変更の進め方)。

正は `docs/` の文書（[一覧](../../AGENTS.md#読む文書)）。このフォルダは作業文書。残す決定は完了時に正へ移す。フォルダは消さない。

## 使い方

- 1 変更 = 1 フォルダ。名前は `NNN-kebab-slug`（3 桁ゼロ埋め）
- 必須: `README.md`（概要）、`tasks.md`（作業のチェックリスト）
- 論点があるとき: `kickoff.md`。調査が要るときだけ `notes.md`
- 画面・E2E・認証方針は正を直接直す。ここへ全文をコピーしない
- 着手したら [status.md](../status.md) の「作業中」に書く。PR は完了の状態にしてから出す（[手順と例外](../development.md#pr-は完了の状態で出す)）
- フォルダを足したら下の一覧に 1 行足す

## 一覧

| 番号 | フォルダ | 状態 | 概要 |
|------|----------|------|------|
| 001 | [001-login-signup](001-login-signup/) | 完了 | ログイン・アカウント作成の修正・改善 |
| 002 | [002-match-negative-score](002-match-negative-score/) | 完了 | 試合の素点にマイナスを入力できない |
| 003 | [003-point-placeholder](003-point-placeholder/) | 完了 | ポイント入力のプレースホルダに 0 を出す |
| 004 | [004-tournament-remove-participant](004-tournament-remove-participant/) | 完了 | 大会の参加者とゲストの「外す」が動かない |
| 005 | [005-profile-logout](005-profile-logout/) | 完了 | プロフィール編集にログアウト |
| 006 | [006-devcontainer-non-root](006-devcontainer-non-root/) | 完了 | 開発コンテナを一般ユーザーで動かす |
| 007 | [007-multi-ai](007-multi-ai/) | 完了 | どの AI でも管理できるようにする |
| 008 | [008-next-16-5](008-next-16-5/) | 完了 | Next.js を 16.5.3 に更新（フォント取得でビルドが失敗する問題） |
| 009 | [009-auth-form-ssr](009-auth-form-ssr/) | 完了 | ログイン・アカウント作成のサーバー描画で `window is not defined` になる |
| 010 | [010-dependency-automation](010-dependency-automation/) | 完了 | 依存の自動更新。Dependabot が更新と脆弱性の PR を作り、人がマージする |
| 011 | [011-withdraw-auth-delete](011-withdraw-auth-delete/) | 完了 | 退会時に Auth の削除が失敗しても分からない |
| 012 | [012-form-action-transition](012-form-action-transition/) | 完了 | ルール・試合・ポイント補正の送信中にボタンが無効にならない |
| 013 | [013-skip-docs-only-ci](013-skip-docs-only-ci/) | 完了 | ドキュメントだけの変更で CI とデプロイを省く。プレビューを止める |
| 014 | [014-keep-played-participants](014-keep-played-participants/) | 完了 | 試合に出た人を大会から外すと試合結果が消える。外せないようにする |
| 015 | [015-slim-docs](015-slim-docs/) | 完了 | 当初の開発の管理文書をアーカイブし、文書を読む場面で分け直す |
| 016 | [016-atomic-match-save](016-atomic-match-save/) | 完了 | 試合の保存に失敗すると結果が消える。1 つのトランザクションで保存する |
| 017 | [017-atomic-tournament-writes](017-atomic-tournament-writes/) | 完了 | 大会の削除とポイントの補正に失敗すると、中途半端な状態が残る。1 つのトランザクションにする |
| 018 | [018-disable-agent-upgrade](018-disable-agent-upgrade/) | 完了 | 開発サーバを起動するたびに `web/AGENTS.md` が作られる |
| 019 | [019-fix-npm-vulnerabilities](019-fix-npm-vulnerabilities/) | 完了 | 今ある npm の脆弱性を直す |
| 020 | [020-single-version-source](020-single-version-source/) | 完了 | Node.js、Supabase CLI、Playwright の版の指定を 1 か所に集める |
| 021 | [021-supabase-cli-v3](021-supabase-cli-v3/) | 完了 | Supabase CLI を 3 系に上げる |
| 022 | [022-held-updates-check](022-held-updates-check/) | 完了 | 据え置き中の版（TypeScript 7 など）を週 1 回点検し、忘れないようにする |
| 023 | [023-staging-environment](023-staging-environment/) | 完了 | 検証用の環境。Vercel の Preview を Supabase の検証用プロジェクトにつなぐ |
| 024 | [024-auto-merge-and-claude-fix](024-auto-merge-and-claude-fix/) | 未着手 | 更新 PR の自動マージと、CI が失敗したときの Claude Code による修正 |
| 025 | [025-supabase-ports](025-supabase-ports/) | 完了 | Supabase のポートが先に使われて CI が失敗するのを防ぐ |
| 026 | [026-revoke-anon-execute](026-revoke-anon-execute/) | 完了 | 未ログインの `anon` が、所属と退会の関数を EXECUTE できないようにする |
| 027 | [027-same-db-privileges](027-same-db-privileges/) | 完了 | DB の権限を、既定の権限によらず手元・CI・本番で同じにする |
| 028 | [028-node-26](028-node-26/) | 未着手 | Node.js を 24 から 26 に上げる |
| 030 | [030-record-rules](030-record-rules/) | 完了 | 記録の決まりを DB で守る（メンバーの出入りと操作ログ、変えられる列と親の関係、試合とルールの値） |
| 031 | [031-session-and-withdraw](031-session-and-withdraw/) | 完了 | データ API の入口で、トークンのセッションと宛先を確かめる。退会を 1 つの関数で終わらせ、アプリから管理用の鍵を無くす |
| 032 | [032-input-limits](032-input-limits/) | 完了 | 文字の長さ、件数、1 日に残せる記録の数に、上限を決める |
| 033 | [033-docs-and-logs](033-docs-and-logs/) | 完了 | 画面の戻り先の決まりをそろえる。文書、応答とログ、大会を作る途中の下書きを整える |
| 034 | [034-email-code-login](034-email-code-login/) | 完了 | メールでのログインを、パスワードから、メールに届くコードに変える。表示名は、最初のログインの後に本人が決める |
| 035 | [035-logout-and-cookies](035-logout-and-cookies/) | 作業中 | ログインの情報を、サーバーだけが扱う形にそろえる。ログアウトの範囲を決め、「すべての端末からログアウト」を足す。画面が読み込んでよい相手を決める |
| 036 | [036-atomic-tournament-create](036-atomic-tournament-create/) | 未着手 | 大会の作成を、1 つの処理にまとめる |
| 037 | [037-e2e-logout-wait](037-e2e-logout-wait/) | 完了 | ときどき失敗する E2E の E-37 を直す。認証の文書を実際の設定に合わせる |
| 038 | [038-form-inputs](038-form-inputs/) | 完了 | 入力の不具合を直す（タイトルの無いポイント、隠れたトビの値、PC で開かない開催日の欄） |
| 039 | [039-keep-login-when-busy](039-keep-login-when-busy/) | 完了 | 混雑でログインの更新を断られたときも、ログインを残す |
| 040 | [040-docs-match-production](040-docs-match-production/) | 完了 | 文書に足りない決まりを書き、応答の種類の説明を本番の実際に合わせる |
| 041 | [041-return-path-header](041-return-path-header/) | 作業中 | ログインの後の戻り先を、ブラウザが付けた値によらず、要求の入口でいつも決める |
