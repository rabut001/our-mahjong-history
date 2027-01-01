-- 034: 本人が表示名を決めたかの印と、それを書く関数。正は docs/er.md の「登録のときの名前」。

-- 今ある行は決め済み。既定値で埋めるので、更新日時は変わらない
ALTER TABLE public.profiles ADD COLUMN display_name_decided_at timestamptz DEFAULT now();
ALTER TABLE public.profiles ALTER COLUMN display_name_decided_at DROP DEFAULT;

-- 戻りの列を足すには、作り直す
DROP FUNCTION public.get_own_profile();
CREATE FUNCTION public.get_own_profile()
RETURNS TABLE (
  id uuid, display_name text, comment text, avatar_url text, display_name_decided_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.comment, p.avatar_url, p.display_name_decided_at
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL
$$;

REVOKE ALL ON FUNCTION public.get_own_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_own_profile() TO authenticated;

CREATE FUNCTION public.decide_display_name(display_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles p
  SET
    display_name = decide_display_name.display_name,
    display_name_decided_at = coalesce(p.display_name_decided_at, now())
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ログイン中の利用中プロフィールが必要です'
      USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_display_name(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_display_name(text) TO authenticated;

-- 登録は、届いた名前の長さや中身によらず通す。
-- メールでの登録は、届いた情報を使わず、仮の名前にする。本人がログインしてから決める
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  candidate text;
  new_display_name text := '名前未設定';
  new_avatar_url text;
BEGIN
  IF COALESCE(NEW.raw_app_meta_data->>'provider', 'email') = 'email' THEN
    INSERT INTO public.profiles (auth_user_id, display_name)
    VALUES (NEW.id, new_display_name);
    RETURN NEW;
  END IF;

  FOREACH candidate IN ARRAY ARRAY[
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  ] LOOP
    candidate := private.trim_text(left(private.trim_text(candidate), 50));
    IF private.is_name(candidate) AND candidate <> '退会済みユーザ' THEN
      new_display_name := candidate;
      EXIT;
    END IF;
  END LOOP;

  new_avatar_url := private.nullify_if_blank(NEW.raw_user_meta_data->>'avatar_url');
  IF new_avatar_url IS NULL THEN
    new_avatar_url := private.nullify_if_blank(NEW.raw_user_meta_data->>'picture');
  END IF;
  IF new_avatar_url !~* '^https://' OR char_length(new_avatar_url) > 2048 THEN
    new_avatar_url := NULL;
  END IF;

  INSERT INTO public.profiles (auth_user_id, display_name, avatar_url, display_name_decided_at)
  VALUES (NEW.id, new_display_name, new_avatar_url, now());

  RETURN NEW;
END;
$$;
