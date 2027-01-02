-- 030: 参加者を足す人の所属を、足す相手より先に見る。所属していない人には、相手が誰でも同じエラーを返す。

CREATE OR REPLACE FUNCTION private.trg_participant_must_be_current_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_community uuid;
BEGIN
  SELECT t.community_id
  INTO parent_community
  FROM public.tournaments t
  WHERE t.id = NEW.tournament_id;

  -- RLS は行の trigger の後に見るので、ここでも所属を見る。大会が無いときも同じ扱い
  IF auth.uid() IS NOT NULL AND NOT private.is_community_member(parent_community) THEN
    RAISE EXCEPTION '大会参加者を変えられるのは所属メンバーだけです'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.community_memberships m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.community_id = parent_community
      AND m.user_id = NEW.user_id
      AND p.withdrawn_at IS NULL
      AND p.auth_user_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION '大会参加者の user_id は当該麻雀グループの現メンバーであること'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;
