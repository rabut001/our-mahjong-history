-- 017: 大会の削除と、ポイントの補正の保存を、それぞれ 1 つのトランザクションで行う。
-- 途中で失敗したら、呼ぶ前の状態が残る。
-- SECURITY INVOKER。表の RLS と制約をそのまま効かせる。

CREATE FUNCTION public.delete_tournament(tournament_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  -- この行のロックで、追加中の試合は保存が終わるのを待って一緒に消し、これからの追加は待たせる
  PERFORM 1
  FROM public.tournaments t
  WHERE t.id = delete_tournament.tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '大会が見つかりません'
      USING ERRCODE = 'P0002';
  END IF;

  -- 試合が参加者とルールを参照しているので、試合から消す
  DELETE FROM public.matches m
  WHERE m.tournament_id = delete_tournament.tournament_id;

  DELETE FROM public.tournament_participants p
  WHERE p.tournament_id = delete_tournament.tournament_id;

  DELETE FROM public.tournament_rules r
  WHERE r.tournament_id = delete_tournament.tournament_id;

  DELETE FROM public.tournaments t
  WHERE t.id = delete_tournament.tournament_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_tournament(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_tournament(uuid)
  TO authenticated;

CREATE FUNCTION public.save_point_adjustments(
  tournament_id uuid,
  adjustments jsonb,
  adjustment_points_1_title text DEFAULT NULL,
  adjustment_points_2_title text DEFAULT NULL,
  adjustment_points_3_title text DEFAULT NULL,
  adjustment_points_4_title text DEFAULT NULL,
  adjustment_points_5_title text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  UPDATE public.tournaments t
  SET
    adjustment_points_1_title = save_point_adjustments.adjustment_points_1_title,
    adjustment_points_2_title = save_point_adjustments.adjustment_points_2_title,
    adjustment_points_3_title = save_point_adjustments.adjustment_points_3_title,
    adjustment_points_4_title = save_point_adjustments.adjustment_points_4_title,
    adjustment_points_5_title = save_point_adjustments.adjustment_points_5_title
  WHERE t.id = save_point_adjustments.tournament_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '大会が見つかりません'
      USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(save_point_adjustments.adjustments)
      AS a (tournament_participant_id uuid)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.tournament_participants p
      WHERE p.id = a.tournament_participant_id
        AND p.tournament_id = save_point_adjustments.tournament_id
    )
  ) THEN
    RAISE EXCEPTION '参加者が見つかりません'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.tournament_point_adjustments (
    tournament_participant_id,
    adjustment_points_1,
    adjustment_points_2,
    adjustment_points_3,
    adjustment_points_4,
    adjustment_points_5
  )
  SELECT
    a.tournament_participant_id,
    a.adjustment_points_1,
    a.adjustment_points_2,
    a.adjustment_points_3,
    a.adjustment_points_4,
    a.adjustment_points_5
  FROM jsonb_to_recordset(save_point_adjustments.adjustments) AS a (
    tournament_participant_id uuid,
    adjustment_points_1 numeric,
    adjustment_points_2 numeric,
    adjustment_points_3 numeric,
    adjustment_points_4 numeric,
    adjustment_points_5 numeric
  )
  ON CONFLICT (tournament_participant_id) DO UPDATE
  SET
    adjustment_points_1 = excluded.adjustment_points_1,
    adjustment_points_2 = excluded.adjustment_points_2,
    adjustment_points_3 = excluded.adjustment_points_3,
    adjustment_points_4 = excluded.adjustment_points_4,
    adjustment_points_5 = excluded.adjustment_points_5;
END;
$$;

REVOKE ALL ON FUNCTION public.save_point_adjustments(uuid, jsonb, text, text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_point_adjustments(uuid, jsonb, text, text, text, text, text)
  TO authenticated;
