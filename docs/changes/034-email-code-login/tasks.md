# 034 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。

## 1 表示名

- [x] 印、`decide_display_name`、`get_own_profile` の列、登録の trigger（`20270102180000_decide_display_name.sql`）
- [x] 前からある行に印が付き、更新日時は変わらない（手元の DB で、前の版から反映して見る）
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 2 パスワード、メールアドレス、メール

- [x] パスワードを空にする（`20270102190000_no_passwords.sql`）
- [x] メールアドレスの変更を断る（`20270102200000_keep_account_email.sql`）
- [x] 手元の Auth の設定と、メールの文面。`staging-db.sh` が文面も写す
- [x] 手元の Auth の API で、登録、2 回目のログイン、退会と登録し直し、管理用の利用者の作成、Google / LINE と同じ形の行の追加を試す。Mailpit で、6 種類のメールを見る
- [x] `bash scripts/check.sh` の `web` と `db`

## 3 画面

- [x] アドレスを入れる画面と、コードを入れる画面。登録も同じ流れ
- [x] 表示名を決める画面。決めるまで、ほかの画面と Server Action を使えない
- [x] 退会が終わっていない人が、表示名の画面とトップの間を行き来し続けない（手元で、同じ状態の人を作って見る）
- [x] パスワードの画面と処理、`/auth/continue`、`/auth/callback` のハッシュ用の HTML を無くす
- [x] E2E のログインを、Mailpit に届いたコードを使う形にする
- [x] 375px で、画面とエラーの文を見る
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 4 ロボット対策

- [x] コードを送る 2 つの所で確認をする。鍵が無ければ、今までどおり動く
- [x] `[auth.captcha]` を無効で置き、環境変数が無くても `supabase start` できる
- [x] 手元で、試験用の鍵を使い、成功、ブラウザでの失敗、チェックの欄、Auth での失敗、使用済み、スクリプトが読めないとき、片方だけ有効なときを見る（375px）
- [x] `next build` した形で、鍵のあるときと無いときを見る
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`

## 検証用の環境での確認

033 の確認の後に行う。

- [ ] 作業 1 の migration を反映した後、前からある `profiles` のすべてに `display_name_decided_at` が入っている

  ```sql
  select count(*) from public.profiles where display_name_decided_at is null;
  ```

- [ ] 前のアプリ（`main`）のままで、メール、Google、LINE でログインでき、プロフィールを保存できる
- [ ] Dashboard に[メールの文面、コードの期限と桁数を写す](../../auth.md#dashboard-に写す)。自分のアドレスで、初めての登録と 2 回目のログインのメールを受け取り、8 桁のコードだけが載っている
- [ ] 新しい画面で、自分のアドレスで登録し、表示名を決める。ログアウトし、もう一度ログインすると、表示名の画面は出ない。コードを続けて送ると、待つように伝える文が出る
- [ ] スマホの実機で、メールのアプリと行き来してコードを入れられる。iPhone では、コードの候補が出るかも見る
- [ ] 招待コードで参加する画面をログインせずに開き、メール、Google、LINE のどれでログインしても、その画面に戻る
- [ ] 作業 2 の migration を反映した後、メールのコード、Google、LINE でログインでき、退会もできる
- [ ] [ロボット対策の確認を有効にする](../../auth.md#有効にする)。本物の鍵で、コードを送り、送り直せる。スマホの実機（Wi-Fi と携帯の回線の両方）でも見る。Auth が Cloudflare に渡す IP アドレスは、アプリのサーバーのもので、確認をした人のものと違う。それで断られないかは、手元では分からない。断られるときは、Auth のログに `captcha protection: request disallowed` と理由が出るので、無効に戻して決め直す
- [ ] 広告を止める機能で `challenges.cloudflare.com` を止めると、決めた文が出る。Supabase で無効にすると、止めたままでも送れる

## 完了

- [ ] この変更の状態を「完了」にする
