-- 032: 1 人が 1 日に残せる記録（操作ログの行）の数。正は docs/er.md の「1 日に残せる記録の数」。

CREATE INDEX activity_logs_actor_created_at_idx
  ON public.activity_logs (actor_user_id, created_at);

-- 行を足す・変える文の前と後に、その人の直近 24 時間の操作ログを数える。消す操作は止めない。
-- 前: 上限に達していたら、1 行も書かずに断る。
-- 後: 操作ログは行ごとの trigger が先に書くので、この文の分も入る。超えたら取り消す
CREATE FUNCTION private.trg_limit_daily_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  max_rows constant integer := 10000;
  allowed constant integer := CASE TG_WHEN WHEN 'BEFORE' THEN max_rows - 1 ELSE max_rows END;
  actor constant uuid := private.current_active_profile_id();
BEGIN
  IF actor IS NULL THEN
    RETURN NULL;
  END IF;

  IF (
    SELECT count(*)
    FROM (
      SELECT 1
      FROM public.activity_logs l
      WHERE l.actor_user_id = actor
        AND l.created_at > now() - interval '24 hours'
      LIMIT allowed + 1
    ) AS recent
  ) > allowed THEN
    RAISE EXCEPTION '1日に保存できる回数を超えました。時間をおいてやり直してください。'
      USING ERRCODE = 'OM001';
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_limit_daily_writes() FROM PUBLIC;

CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.communities
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.communities
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.community_memberships
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.community_memberships
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.community_rules
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.community_rules
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.community_invite_codes
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.community_invite_codes
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.tournaments
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.tournaments
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.tournament_rules
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.tournament_rules
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.tournament_participants
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.tournament_participants
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.tournament_point_adjustments
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.tournament_point_adjustments
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.matches
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.matches
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_before BEFORE INSERT OR UPDATE ON public.match_results
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
CREATE TRIGGER trg_limit_daily_writes_after AFTER INSERT OR UPDATE ON public.match_results
  FOR EACH STATEMENT EXECUTE FUNCTION private.trg_limit_daily_writes();
