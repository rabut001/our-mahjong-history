-- 030: 数と開催日の範囲。正は docs/er.md の「値の範囲」、画面の側は web/src/lib/domain/limits.ts。
-- 両側を決めるので、NaN と無限大も入らない。

ALTER TABLE public.community_rules
  ADD CONSTRAINT community_rules_score_range_chk CHECK (
    starting_score BETWEEN 0 AND 1000000
    AND return_score BETWEEN 0 AND 1000000
  ),
  ADD CONSTRAINT community_rules_uma_range_chk CHECK (
    (uma_points_1 IS NULL OR uma_points_1 BETWEEN -100000 AND 100000)
    AND (uma_points_2 IS NULL OR uma_points_2 BETWEEN -100000 AND 100000)
  ),
  DROP CONSTRAINT community_rules_rate_chk,
  ADD CONSTRAINT community_rules_rate_chk CHECK (rate BETWEEN 0 AND 1000);

ALTER TABLE public.tournament_rules
  ADD CONSTRAINT tournament_rules_score_range_chk CHECK (
    starting_score BETWEEN 0 AND 1000000
    AND return_score BETWEEN 0 AND 1000000
  ),
  ADD CONSTRAINT tournament_rules_uma_range_chk CHECK (
    (uma_points_1 IS NULL OR uma_points_1 BETWEEN -100000 AND 100000)
    AND (uma_points_2 IS NULL OR uma_points_2 BETWEEN -100000 AND 100000)
  ),
  DROP CONSTRAINT tournament_rules_rate_chk,
  ADD CONSTRAINT tournament_rules_rate_chk CHECK (rate BETWEEN 0 AND 1000);

ALTER TABLE public.tournaments
  ADD CONSTRAINT tournaments_held_on_range_chk CHECK (
    held_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'
  );

ALTER TABLE public.tournament_point_adjustments
  ADD CONSTRAINT tournament_point_adjustments_range_chk CHECK (
    adjustment_points_1 BETWEEN -100000 AND 100000
    AND adjustment_points_2 BETWEEN -100000 AND 100000
    AND adjustment_points_3 BETWEEN -100000 AND 100000
    AND adjustment_points_4 BETWEEN -100000 AND 100000
    AND adjustment_points_5 BETWEEN -100000 AND 100000
  );

ALTER TABLE public.match_results
  ADD CONSTRAINT match_results_score_range_chk CHECK (score BETWEEN -1000000 AND 1000000),
  ADD CONSTRAINT match_results_breakdown_range_chk CHECK (
    base_points BETWEEN -100000 AND 100000
    AND uma_points BETWEEN -100000 AND 100000
    AND tobi_points BETWEEN -100000 AND 100000
    AND yakitori_points BETWEEN -100000 AND 100000
    AND other_points_1 BETWEEN -100000 AND 100000
    AND other_points_2 BETWEEN -100000 AND 100000
    AND other_points_3 BETWEEN -100000 AND 100000
    AND other_points_4 BETWEEN -100000 AND 100000
    AND other_points_5 BETWEEN -100000 AND 100000
    AND manual_points_1 BETWEEN -100000 AND 100000
    AND manual_points_2 BETWEEN -100000 AND 100000
    AND manual_points_3 BETWEEN -100000 AND 100000
  ),
  -- 内訳 12 列の上限 × レートの上限
  ADD CONSTRAINT match_results_points_range_chk CHECK (points BETWEEN -1200000000 AND 1200000000);
