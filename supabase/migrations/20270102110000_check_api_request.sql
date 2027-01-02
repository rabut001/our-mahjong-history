-- 031: データ API の要求は、本体の前に private.check_api_request を通す。
-- 利用者の要求を受け付けるのは、宛先が authenticated で、セッションが続いているトークンだけ。
-- 止め方・戻し方は docs/development.md の「データ API の入口の関数を止める」。

CREATE FUNCTION private.check_api_request()
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  claims jsonb;
BEGIN
  -- 未ログインと管理用の鍵には、セッションが無い。何ができるかは GRANT が決める
  IF current_setting('role', true) IN ('anon', 'service_role') THEN
    RETURN;
  END IF;

  claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;

  -- 宛先は 1 つの文字列か、文字列の配列。? はどちらにも使える
  IF (claims -> 'aud' ? 'authenticated') IS NOT TRUE
    OR NOT EXISTS (
      SELECT 1
      FROM auth.sessions s
      JOIN auth.users u ON u.id = s.user_id
      WHERE s.user_id = auth.uid()
        AND s.id::text = claims ->> 'session_id'
        AND (s.not_after IS NULL OR s.not_after > now())
        AND (u.banned_until IS NULL OR u.banned_until <= now())
    )
  THEN
    -- PostgREST が、message を本文に、detail を状態コードとヘッダーにする。headers は空でも要る
    RAISE SQLSTATE 'PGRST' USING
      MESSAGE = '{"code":"session_invalid","message":"ログインし直してください。"}',
      DETAIL = '{"status":401,"headers":{}}';
  END IF;
END;
$$;

-- 要求のロールに切り替わった後に呼ばれるので、3 つのロールのどれにも要る
REVOKE ALL ON FUNCTION private.check_api_request() FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon;
GRANT EXECUTE ON FUNCTION private.check_api_request() TO anon, authenticated, service_role;

ALTER ROLE authenticator SET pgrst.db_pre_request = 'private.check_api_request';
NOTIFY pgrst, 'reload config';
