-- 030: 自分のプロフィールを読む関数と、招待コードを発行する関数。

CREATE FUNCTION public.get_own_profile()
RETURNS TABLE (id uuid, display_name text, comment text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.comment, p.avatar_url
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL
$$;

REVOKE ALL ON FUNCTION public.get_own_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_own_profile() TO authenticated;

CREATE FUNCTION public.issue_invite_code(community_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  random_bytes constant bytea := extensions.gen_random_bytes(10);
  actor uuid;
  new_code text;
BEGIN
  actor := private.current_active_profile_id();
  IF actor IS NULL OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログイン中の利用中プロフィールが必要です'
      USING ERRCODE = '42501';
  END IF;

  -- この行のロックで、重なった除名の確定を待ってから所属を見る。同時の発行は順番に処理する
  PERFORM 1
  FROM public.communities c
  WHERE c.id = issue_invite_code.community_id
  FOR NO KEY UPDATE;

  IF NOT private.is_community_member(issue_invite_code.community_id) THEN
    RAISE EXCEPTION '招待コードを発行できるのは所属メンバーだけです'
      USING ERRCODE = '42501';
  END IF;

  -- 字母は 32 文字。1 バイトの下位 5 ビットで、どの文字も同じ確率になる
  SELECT string_agg(substr(alphabet, (get_byte(random_bytes, i) & 31) + 1, 1), '')
  INTO new_code
  FROM generate_series(0, 9) AS i;

  DELETE FROM public.community_invite_codes i
  WHERE i.community_id = issue_invite_code.community_id;

  -- 期限は、日本時間の今日から 7 日後の正午。参加の判定は日付で行う
  INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by)
  VALUES (
    issue_invite_code.community_id,
    new_code,
    ((timezone('Asia/Tokyo', now()))::date + 7 + time '12:00') AT TIME ZONE 'Asia/Tokyo',
    actor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.issue_invite_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_invite_code(uuid) TO authenticated;
