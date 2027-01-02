-- 030: メンバーを除名したら、その麻雀グループの招待コードを無効にする。除名できるのは所属メンバーだけ。

-- 除名は、操作した人と、外れる人が違うこと。ログインしていない操作（SQL Editor など）は除名として扱わない。
CREATE FUNCTION private.trg_revoke_invite_code_on_removal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR private.current_active_profile_id() = OLD.user_id THEN
    RETURN OLD;
  END IF;

  -- この行のロックで、発行中のコードは確定を待って一緒に消し、これからの発行と参加は待たせる。
  -- 重なった除名・離脱・退会の確定も待つ
  PERFORM 1
  FROM public.communities c
  WHERE c.id = OLD.community_id
  FOR UPDATE;

  -- 麻雀グループの行を消したときの CASCADE の分は、除名ではない
  IF NOT FOUND THEN
    RETURN OLD;
  END IF;

  -- RLS は文の始まりの時点で所属を見るので、待った後の状態で見直す。
  -- 1 つの文で自分の行も一緒に消したときも、ここで断る
  IF NOT private.is_community_member(OLD.community_id) THEN
    RAISE EXCEPTION 'メンバーを外せるのは所属メンバーだけです'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.community_invite_codes i
  WHERE i.community_id = OLD.community_id;

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_revoke_invite_code_on_removal() FROM PUBLIC;

-- 名前順で、操作ログより後に動く。最後の 1 人の判定は、すべての行が済んだ後
CREATE TRIGGER trg_revoke_invite_code_on_removal
  AFTER DELETE ON public.community_memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_revoke_invite_code_on_removal();

-- 発行は、重なった除名の確定を待ち、その後の所属で判定する。
-- RLS は文の始まりの時点で所属を見るので、それだけでは待った後の状態にならない。
CREATE FUNCTION private.trg_invite_code_issuer_is_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM 1
  FROM public.communities c
  WHERE c.id = NEW.community_id
  FOR KEY SHARE;

  IF NOT private.is_community_member(NEW.community_id) THEN
    RAISE EXCEPTION '招待コードを発行できるのは所属メンバーだけです'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_invite_code_issuer_is_member() FROM PUBLIC;

CREATE TRIGGER trg_invite_issuer_is_member
  BEFORE INSERT ON public.community_invite_codes
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_invite_code_issuer_is_member();

CREATE OR REPLACE FUNCTION public.join_community(code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  normalized text;
  target_community uuid;
  invite public.community_invite_codes%ROWTYPE;
BEGIN
  -- 重なった本人の退会の確定を待つ。退会した後なら、行が見つからない。
  -- 退会と同じく、プロフィール、麻雀グループの順にロックする
  SELECT p.id
  INTO actor
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL
  FOR KEY SHARE;

  IF actor IS NULL THEN
    RAISE EXCEPTION 'ログイン中の利用中プロフィールが必要です'
      USING ERRCODE = '42501';
  END IF;

  normalized := private.normalize_invite_code(code);

  SELECT c.community_id
  INTO target_community
  FROM public.community_invite_codes c
  WHERE c.code = normalized;

  -- 重なった除名の確定を待ってから、コードを読み直す
  PERFORM 1
  FROM public.communities c
  WHERE c.id = target_community
  FOR KEY SHARE;

  SELECT *
  INTO invite
  FROM public.community_invite_codes c
  WHERE c.code = normalized
    AND c.community_id = target_community;

  IF invite.id IS NULL THEN
    RAISE EXCEPTION '招待コードが無効です'
      USING ERRCODE = 'P0002';
  END IF;

  IF (timezone('Asia/Tokyo', now()))::date
     > (timezone('Asia/Tokyo', invite.expires_at))::date THEN
    RAISE EXCEPTION '招待コードの期限が切れています'
      USING ERRCODE = 'P0002';
  END IF;

  -- 所属していれば INSERT しない。除名が確定していない行を待つと、互いのロックを待ち合う
  IF EXISTS (
    SELECT 1
    FROM public.community_memberships m
    WHERE m.community_id = invite.community_id
      AND m.user_id = actor
  ) THEN
    RETURN invite.community_id;
  END IF;

  INSERT INTO public.community_memberships (community_id, user_id)
  VALUES (invite.community_id, actor)
  ON CONFLICT (community_id, user_id) DO NOTHING;

  RETURN invite.community_id;
END;
$$;
