-- 030: 試合と試合結果がそろっていることを、確定のときに確かめる。
-- 決まりの正は docs/er.md の「試合がそろっていることの決まり」。
-- save_match が試合と結果を順に書くので、途中ではなく確定のときに見る。

CREATE FUNCTION private.trg_check_match_on_commit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_match_id uuid;
  rule public.tournament_rules%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME = 'matches' THEN
    target_match_id := NEW.id;
  ELSE
    target_match_id := COALESCE(NEW.match_id, OLD.match_id);
  END IF;

  -- この行のロックで、同じ試合の同時の変更は、先の確定を待ってから合わせた結果で見る
  PERFORM 1
  FROM public.matches m
  WHERE m.id = target_match_id
  FOR NO KEY UPDATE;

  -- 試合ごと消えたときは、見るものが無い
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- 使用ルールの行もロックし、重なったルールの変更の確定を待ってから、変わった後の値で見る。
  -- これからの変更は待たせ、使用中として断らせる。試合どうしは待たせないよう、FOR SHARE にする。
  -- 試合、ルールの順は、大会の削除と同じ
  SELECT r.*
  INTO rule
  FROM public.matches m
  JOIN public.tournament_rules r ON r.id = m.tournament_rule_id
  WHERE m.id = target_match_id
  FOR SHARE OF r;

  IF (
    SELECT count(*) FROM public.match_results r WHERE r.match_id = target_match_id
  ) <> rule.player_count THEN
    RAISE EXCEPTION '試合結果の件数は、使用ルールの人数と同じであること'
      USING ERRCODE = '23514';
  END IF;

  IF rule.player_count = 3 AND EXISTS (
    SELECT 1 FROM public.match_results r WHERE r.match_id = target_match_id AND r.seat = 'north'
  ) THEN
    RAISE EXCEPTION '三麻では北家を使わない'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.match_results r
    WHERE r.match_id = target_match_id
      AND r.rank <> 1 + (
        SELECT count(*)
        FROM public.match_results higher
        WHERE higher.match_id = target_match_id
          AND higher.score > r.score
      )
  ) THEN
    RAISE EXCEPTION '順位は、点数の高い順であること'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.match_results r
    WHERE r.match_id = target_match_id
      AND (
        (NOT rule.uma_enabled AND r.uma_points <> 0)
        OR (NOT rule.tobi_enabled AND r.tobi_points <> 0)
        OR (NOT rule.yakitori_enabled AND r.yakitori_points <> 0)
        OR (private.nullify_if_blank(rule.other_points_1_name) IS NULL AND r.other_points_1 <> 0)
        OR (private.nullify_if_blank(rule.other_points_2_name) IS NULL AND r.other_points_2 <> 0)
        OR (private.nullify_if_blank(rule.other_points_3_name) IS NULL AND r.other_points_3 <> 0)
        OR (private.nullify_if_blank(rule.other_points_4_name) IS NULL AND r.other_points_4 <> 0)
        OR (private.nullify_if_blank(rule.other_points_5_name) IS NULL AND r.other_points_5 <> 0)
      )
  ) THEN
    RAISE EXCEPTION '使用ルールで使わない枠の値は 0 であること'
      USING ERRCODE = '23514';
  END IF;

  -- アプリは浮動小数で計算するので、わずかな差は許す
  IF EXISTS (
    SELECT 1
    FROM public.match_results r
    WHERE r.match_id = target_match_id
      AND abs(r.points - rule.rate * (
        r.base_points + r.uma_points + r.tobi_points + r.yakitori_points
        + r.other_points_1 + r.other_points_2 + r.other_points_3 + r.other_points_4 + r.other_points_5
        + r.manual_points_1 + r.manual_points_2 + r.manual_points_3
      )) > 0.01
  ) THEN
    RAISE EXCEPTION '試合のポイントは、内訳の合計にレートを掛けた値であること'
      USING ERRCODE = '23514';
  END IF;

  -- created_at はアプリから書けず、now() は同じトランザクションの中で変わらない
  IF TG_TABLE_NAME = 'matches' AND TG_OP = 'UPDATE' THEN
    IF NEW.tournament_rule_id IS DISTINCT FROM OLD.tournament_rule_id AND EXISTS (
      SELECT 1
      FROM public.match_results r
      WHERE r.match_id = target_match_id
        AND r.created_at <> now()
    ) THEN
      RAISE EXCEPTION '使用ルールを変えるときは、試合結果も入れ替えること'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_check_match_on_commit() FROM PUBLIC;

CREATE CONSTRAINT TRIGGER trg_matches_check_on_commit
  AFTER INSERT OR UPDATE OF tournament_rule_id ON public.matches
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_check_match_on_commit();

CREATE CONSTRAINT TRIGGER trg_match_results_check_on_commit
  AFTER INSERT OR UPDATE OR DELETE ON public.match_results
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_check_match_on_commit();
