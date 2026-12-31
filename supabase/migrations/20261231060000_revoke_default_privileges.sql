-- 既定の権限をなくし、今あるものの権限を揃える（docs/changes/027-same-db-privileges/）。
-- 権限の正は supabase/ci/check-grants.sql。

-- postgres がこれから public に作るものを、API のロールに自動で公開しない。
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
-- 関数の PUBLIC への EXECUTE は Postgres 本体の既定。スキーマを指定した REVOKE では外せない。
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- 甘い既定の環境でだけ付いている。アプリは service_role で RPC を呼ばない。
REVOKE EXECUTE ON FUNCTION
  public.create_community(text, text),
  public.join_community(text),
  public.leave_community(uuid),
  public.withdraw_account(),
  public.save_match(uuid, uuid, jsonb, uuid, text, text, text, text),
  public.save_point_adjustments(uuid, jsonb, text, text, text, text, text),
  public.delete_tournament(uuid)
FROM service_role;

-- trigger の起動に EXECUTE は要らない。nullify_if_blank は、profiles を更新する人の権限で
-- trg_protect_profile_tombstone の中から呼ばれるので、明示して付ける。
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.nullify_if_blank(text) TO authenticated, service_role;
