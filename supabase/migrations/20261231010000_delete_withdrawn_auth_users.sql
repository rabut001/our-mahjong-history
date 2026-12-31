-- 011: 退会時に消し損ねた auth.users を、1 時間ごとに消す。
-- 対象は profiles から指されていない行だけ。登録時は trigger が同じトランザクションで
-- profiles を作るので、指されていないのは退会した人だけになる。
-- 条件を誤っても、利用中の人は private.trg_protect_profile_tombstone が拒否して消えない。

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE FUNCTION private.delete_withdrawn_auth_users()
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  DELETE FROM auth.users u
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.auth_user_id = u.id
  )
$$;

REVOKE ALL ON FUNCTION private.delete_withdrawn_auth_users() FROM PUBLIC;

SELECT cron.schedule(
  'delete-withdrawn-auth-users',
  '17 * * * *',
  'SELECT private.delete_withdrawn_auth_users()'
);
