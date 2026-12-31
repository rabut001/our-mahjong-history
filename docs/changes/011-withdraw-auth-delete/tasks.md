# 011 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。原因と論点は [kickoff.md](kickoff.md)。

## 0 準備

- [ ] [009](../009-auth-form-ssr/) が `main` に入っている
- [ ] `main` から作業ブランチを切る（例: `fix/withdraw-auth-delete`）
- [ ] [kickoff.md](kickoff.md) の A〜D をユーザーと決め、結論を書く
- [ ] [status.md](../../status.md) の「次のアクション」をこのフォルダへ

## 1 仕様（実装より前）

- [ ] [overview.md の退会](../../overview.md#退会墓石) に、Auth の削除に失敗したときの動作を書く
- [ ] 画面の動作が変わるなら [ui-spec.md](../../ui-spec.md) も直す

## 2 実装

- [ ] ローカルで `SUPABASE_SERVICE_ROLE_KEY` を無効な値にし、今の動作（成功に見えるが `auth.users` が残る）を再現する
- [ ] `withdrawAccountAction` を直す
- [ ] 失敗時の分岐の Vitest

## 3 確認

- [ ] キーが無い: 退会が始まらず、`profiles` は利用中のまま
- [ ] キーが無効: 失敗がログに残る。メールアドレスやキーは出ない
- [ ] 正常: 今までどおり墓石になり、`auth.users` から消える
- [ ] `bash scripts/check.sh web` と `e2e`（退会は E2E の対象外なので、上の 3 つは手で確かめる）
- [ ] 本番の `auth.users` に、`profiles.auth_user_id` から指されていない行が残っていないか、ユーザーが確認する

## 4 完了

- [ ] この変更の状態を「完了」にし、[status.md](../../status.md) の「次のアクション」を次の作業へ
- [ ] PR。CI（`db` / `web` / `e2e`）の合格後にマージ
