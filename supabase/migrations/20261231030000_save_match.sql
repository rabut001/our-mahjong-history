-- 016: 試合と試合結果を 1 つのトランザクションで保存する。
-- 途中で失敗したら、編集前の試合と結果が残り、新規作成では何も残らない。
-- SECURITY INVOKER。表の RLS と制約をそのまま効かせる。

CREATE FUNCTION public.save_match(
  tournament_id uuid,
  tournament_rule_id uuid,
  results jsonb,
  match_id uuid DEFAULT NULL,
  comment text DEFAULT NULL,
  manual_points_1_title text DEFAULT NULL,
  manual_points_2_title text DEFAULT NULL,
  manual_points_3_title text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  saved_id uuid;
BEGIN
  IF save_match.match_id IS NULL THEN
    INSERT INTO public.matches (
      tournament_id,
      tournament_rule_id,
      comment,
      manual_points_1_title,
      manual_points_2_title,
      manual_points_3_title
    ) VALUES (
      save_match.tournament_id,
      save_match.tournament_rule_id,
      save_match.comment,
      save_match.manual_points_1_title,
      save_match.manual_points_2_title,
      save_match.manual_points_3_title
    )
    RETURNING id INTO saved_id;
  ELSE
    -- この行のロックで、同じ試合の同時の編集は先の保存が終わるまで待つ
    UPDATE public.matches m
    SET
      tournament_rule_id = save_match.tournament_rule_id,
      comment = save_match.comment,
      manual_points_1_title = save_match.manual_points_1_title,
      manual_points_2_title = save_match.manual_points_2_title,
      manual_points_3_title = save_match.manual_points_3_title
    WHERE m.id = save_match.match_id
      AND m.tournament_id = save_match.tournament_id
    RETURNING m.id INTO saved_id;

    IF saved_id IS NULL THEN
      RAISE EXCEPTION '試合が見つかりません'
        USING ERRCODE = 'P0002';
    END IF;

    DELETE FROM public.match_results r
    WHERE r.match_id = saved_id;
  END IF;

  INSERT INTO public.match_results (
    match_id,
    tournament_participant_id,
    seat,
    score,
    base_points,
    uma_points,
    tobi_points,
    yakitori_points,
    other_points_1,
    other_points_2,
    other_points_3,
    other_points_4,
    other_points_5,
    manual_points_1,
    manual_points_2,
    manual_points_3,
    points,
    rank
  )
  SELECT
    saved_id,
    r.tournament_participant_id,
    r.seat,
    r.score,
    r.base_points,
    r.uma_points,
    r.tobi_points,
    r.yakitori_points,
    r.other_points_1,
    r.other_points_2,
    r.other_points_3,
    r.other_points_4,
    r.other_points_5,
    r.manual_points_1,
    r.manual_points_2,
    r.manual_points_3,
    r.points,
    r.rank
  FROM jsonb_to_recordset(save_match.results) AS r (
    tournament_participant_id uuid,
    seat public.seat,
    score integer,
    base_points numeric,
    uma_points numeric,
    tobi_points numeric,
    yakitori_points numeric,
    other_points_1 numeric,
    other_points_2 numeric,
    other_points_3 numeric,
    other_points_4 numeric,
    other_points_5 numeric,
    manual_points_1 numeric,
    manual_points_2 numeric,
    manual_points_3 numeric,
    points numeric,
    rank integer
  );

  RETURN saved_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_match(uuid, uuid, jsonb, uuid, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_match(uuid, uuid, jsonb, uuid, text, text, text, text)
  TO authenticated;
