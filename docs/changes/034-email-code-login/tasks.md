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
- [x] `bash scripts/check.sh` の `web` と `db`。`e2e` は、画面を変えてから通す

## 検証用の環境での確認

033 の確認の後に行う。

- [ ] 作業 1 の migration を反映した後、前からある `profiles` のすべてに `display_name_decided_at` が入っている

  ```sql
  select count(*) from public.profiles where display_name_decided_at is null;
  ```

- [ ] 前のアプリ（`main`）のままで、メール、Google、LINE でログインでき、プロフィールを保存できる
- [ ] Dashboard に[メールの文面、コードの期限と桁数を写す](../../auth.md#dashboard-に写す)。自分のアドレスで、初めての登録と 2 回目のログインのメールを受け取り、8 桁のコードだけが載っている
- [ ] 作業 2 の migration を反映した後、メールのコード、Google、LINE でログインでき、退会もできる

## 完了

- [ ] この変更の状態を「完了」にする
