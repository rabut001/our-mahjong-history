# 011 タスク

進捗の正は [status.md](../../status.md)。作業の正は本ファイル。原因と論点は [kickoff.md](kickoff.md)。

## 0 準備

- [x] [009](../009-auth-form-ssr/) が `main` に入っている
- [x] `main` から作業ブランチを切る（例: `fix/withdraw-auth-delete`）
- [x] [kickoff.md](kickoff.md) の A〜D をユーザーと決め、結論を書く
- [x] [status.md](../../status.md) の「次のアクション」をこのフォルダへ

## 1 仕様（実装より前）

- [x] [overview.md の退会](../../overview.md#退会墓石) に、Auth の削除に失敗したときの動作を書く
- [x] [ui-spec.md](../../ui/README.md) に、退会が完了していない人のトップを書く
- [x] [er.md](../../er.md) と [test-cases.md](../../test-cases.md) に、残った Auth の片付けを書く

## 2 実装

- [x] ローカルで `SUPABASE_SERVICE_ROLE_KEY` を無効な値にし、今の動作（成功に見えるが `auth.users` が残る）を再現する
- [x] 片付けの関数と定期実行の migration、pgTAP
- [x] `withdrawAccountAction` を直す
- [x] 退会が完了していない人のトップと、退会を完了する Action
- [x] 失敗時の分岐の Vitest

## 3 確認

- [x] キーが無い: 退会が始まらず、`profiles` は利用中のまま
- [x] キーが無効: 画面は退会完了になり、失敗がログに残る。メールアドレスやキーは出ない
- [x] 残った Auth で再ログイン: トップの案内から退会を完了でき、同じメールアドレスで登録し直せる
- [x] 残った Auth が定期実行で消える
- [x] 正常: 今までどおり墓石になり、`auth.users` から消える
- [x] `bash scripts/check.sh` の `web`、`db`、`e2e`（退会は E2E の対象外なので、上の 5 つは手で確かめる）
- [x] 本番で `pg_cron` を有効にできる（ユーザー。2026-12-31 に有効化済み）

## 4 完了

- [x] この変更の状態を「完了」にし、[status.md](../../status.md) の「次のアクション」を次の作業へ
- [x] PR。CI（`db` / `web` / `e2e`）の合格後にマージ
- [x] 本番に migration を反映する（`db push`。ユーザーの依頼後）。**反映の前に**、消える対象を Supabase の SQL Editor で確かめる。退会した覚えのない人が出たら反映しない（2026-12-31 にユーザーが確認。0 件）。反映漏れだった [004](../004-tournament-remove-participant/) の `20260821010000_participant_match_results_cascade.sql` も一緒に反映した

```sql
select u.id, u.created_at, u.last_sign_in_at
from auth.users u
where not exists (select 1 from public.profiles p where p.auth_user_id = u.id);
```
