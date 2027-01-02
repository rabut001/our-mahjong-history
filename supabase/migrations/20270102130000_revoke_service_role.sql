-- 031: アプリは管理用の鍵（service_role）を使わないので、表と関数の権限を付けない。
-- 残すのは、データ API の入口を通るための private の USAGE と private.check_api_request だけ。

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM service_role;

REVOKE EXECUTE ON FUNCTION
  private.is_community_member(uuid),
  private.current_active_profile_id(),
  private.nullify_if_blank(text)
FROM service_role;
