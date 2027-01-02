-- 032: 文字の長さと、小数の桁数。正は docs/er.md の「文字の長さ」と「値の範囲」、
-- 画面の側は web/src/lib/domain/limits.ts と text.ts。

-- 前後の空白を除く。並びは JavaScript の trim と同じ。btrim の既定は半角の空白だけ
CREATE FUNCTION private.trim_text(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
  SELECT btrim(
    value,
    E' \t\n\u000B\f\r\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'
  )
$$;

-- 必須の名前。50 文字までで、見える文字が 1 つ以上ある。
-- 見える文字は、空白、改行、制御文字、ゼロ幅の文字、空白に見える文字のどれでもないもの
CREATE FUNCTION private.is_name(value text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
  SELECT char_length(value) <= 50
    AND value ~ '[^\u0001-\u0020\u007F-\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u2028-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB\U000E0000-\U000E0FFF]'
$$;

-- CHECK は、書き込む人の権限で動く
REVOKE ALL ON FUNCTION private.trim_text(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_name(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.trim_text(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_name(text) TO authenticated;

-- 登録は、届いた名前の長さや中身によらず通す。
-- 使える候補が無ければ「名前未設定」にする。本人がプロフィールで変えられる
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
  provider text;
BEGIN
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

  provider := COALESCE(NEW.raw_app_meta_data->>'provider', 'email');
  IF provider IS DISTINCT FROM 'email' THEN
    new_avatar_url := private.nullify_if_blank(NEW.raw_user_meta_data->>'avatar_url');
    IF new_avatar_url IS NULL THEN
      new_avatar_url := private.nullify_if_blank(NEW.raw_user_meta_data->>'picture');
    END IF;
    IF new_avatar_url !~* '^https://' OR char_length(new_avatar_url) > 2048 THEN
      new_avatar_url := NULL;
    END IF;
  END IF;

  INSERT INTO public.profiles (auth_user_id, display_name, avatar_url)
  VALUES (NEW.id, new_display_name, new_avatar_url);

  RETURN NEW;
END;
$$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_display_name_chk CHECK (private.is_name(display_name)),
  ADD CONSTRAINT profiles_comment_length_chk CHECK (char_length(comment) <= 1000),
  ADD CONSTRAINT profiles_avatar_url_length_chk CHECK (char_length(avatar_url) <= 2048);

ALTER TABLE public.communities
  ADD CONSTRAINT communities_name_chk CHECK (private.is_name(name)),
  ADD CONSTRAINT communities_comment_length_chk CHECK (char_length(comment) <= 1000);

ALTER TABLE public.community_rules
  ADD CONSTRAINT community_rules_name_chk CHECK (private.is_name(name)),
  ADD CONSTRAINT community_rules_other_names_length_chk CHECK (
    char_length(other_points_1_name) <= 50
    AND char_length(other_points_2_name) <= 50
    AND char_length(other_points_3_name) <= 50
    AND char_length(other_points_4_name) <= 50
    AND char_length(other_points_5_name) <= 50
  ),
  ADD CONSTRAINT community_rules_notes_length_chk CHECK (char_length(notes) <= 1000),
  ADD CONSTRAINT community_rules_rate_scale_chk CHECK (scale(rate) <= 50);

ALTER TABLE public.tournament_rules
  ADD CONSTRAINT tournament_rules_name_chk CHECK (private.is_name(name)),
  ADD CONSTRAINT tournament_rules_other_names_length_chk CHECK (
    char_length(other_points_1_name) <= 50
    AND char_length(other_points_2_name) <= 50
    AND char_length(other_points_3_name) <= 50
    AND char_length(other_points_4_name) <= 50
    AND char_length(other_points_5_name) <= 50
  ),
  ADD CONSTRAINT tournament_rules_notes_length_chk CHECK (char_length(notes) <= 1000),
  ADD CONSTRAINT tournament_rules_rate_scale_chk CHECK (scale(rate) <= 50);

ALTER TABLE public.tournaments
  ADD CONSTRAINT tournaments_name_chk CHECK (private.is_name(name)),
  ADD CONSTRAINT tournaments_titles_length_chk CHECK (
    char_length(adjustment_points_1_title) <= 50
    AND char_length(adjustment_points_2_title) <= 50
    AND char_length(adjustment_points_3_title) <= 50
    AND char_length(adjustment_points_4_title) <= 50
    AND char_length(adjustment_points_5_title) <= 50
  ),
  ADD CONSTRAINT tournaments_memo_length_chk CHECK (char_length(memo) <= 1000);

-- ゲストは名前だけで見分けるので、前後の空白の違いで別の人にしない
ALTER TABLE public.tournament_participants
  DROP CONSTRAINT tournament_participants_guest_name_chk,
  ADD CONSTRAINT tournament_participants_guest_name_chk CHECK (
    private.is_name(guest_display_name)
    AND guest_display_name = private.trim_text(guest_display_name)
  );

ALTER TABLE public.matches
  ADD CONSTRAINT matches_titles_length_chk CHECK (
    char_length(manual_points_1_title) <= 50
    AND char_length(manual_points_2_title) <= 50
    AND char_length(manual_points_3_title) <= 50
  ),
  ADD CONSTRAINT matches_comment_length_chk CHECK (char_length(comment) <= 1000);

ALTER TABLE public.tournament_point_adjustments
  ADD CONSTRAINT tournament_point_adjustments_scale_chk CHECK (
    greatest(
      scale(adjustment_points_1), scale(adjustment_points_2), scale(adjustment_points_3),
      scale(adjustment_points_4), scale(adjustment_points_5)
    ) <= 50
  );

ALTER TABLE public.match_results
  ADD CONSTRAINT match_results_scale_chk CHECK (
    greatest(
      scale(base_points), scale(uma_points), scale(tobi_points), scale(yakitori_points),
      scale(other_points_1), scale(other_points_2), scale(other_points_3), scale(other_points_4),
      scale(other_points_5),
      scale(manual_points_1), scale(manual_points_2), scale(manual_points_3),
      scale(points)
    ) <= 50
  );
