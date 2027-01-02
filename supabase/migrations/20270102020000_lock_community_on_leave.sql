-- 030: 最後の 1 人かどうかを、同じ麻雀グループの出入りが重なっても 1 つずつ順番に判定する。
-- 行ごとではなく文の終わりに 1 度だけ動かし、その文で消える行がすべて消えた後の状態で見る。

DROP TRIGGER trg_zzz_delete_community_if_last_member ON public.community_memberships;

CREATE OR REPLACE FUNCTION private.trg_delete_community_if_last_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  left_community uuid;
BEGIN
  FOR left_community IN
    SELECT DISTINCT r.community_id
    FROM removed_memberships r
    ORDER BY r.community_id
  LOOP
    -- この行のロックで、重なった離脱・除名・参加の確定を待ってから、残りの人を数える。
    -- 参加は FK の確認でこの行を FOR KEY SHARE でロックするので、FOR UPDATE にする
    PERFORM 1
    FROM public.communities c
    WHERE c.id = left_community
    FOR UPDATE;

    -- 麻雀グループの行を消したときの CASCADE の分は、見るものが無い
    CONTINUE WHEN NOT FOUND;

    CONTINUE WHEN EXISTS (
      SELECT 1
      FROM public.community_memberships m
      WHERE m.community_id = left_community
    );

    DELETE FROM public.matches
    WHERE tournament_id IN (
      SELECT id FROM public.tournaments WHERE community_id = left_community
    );

    DELETE FROM public.tournament_participants
    WHERE tournament_id IN (
      SELECT id FROM public.tournaments WHERE community_id = left_community
    );

    DELETE FROM public.tournament_rules
    WHERE tournament_id IN (
      SELECT id FROM public.tournaments WHERE community_id = left_community
    );

    DELETE FROM public.tournaments
    WHERE community_id = left_community;

    DELETE FROM public.community_rules
    WHERE community_id = left_community;

    DELETE FROM public.communities
    WHERE id = left_community;
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_zzz_delete_community_if_last_member
  AFTER DELETE ON public.community_memberships
  REFERENCING OLD TABLE AS removed_memberships
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_delete_community_if_last_member();
