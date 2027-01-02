-- 030: 書ける列を、列ごとに決める。権限の正は supabase/ci/check-grants.sql。
-- 親（行が指す先）と日時は、作った後に変えない。例外は試合の使用ルールで、同じ大会の中だけ（複合 FK）。
-- 表の単位の REVOKE は、列の権限も外す。

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, comment) ON public.profiles TO authenticated;

REVOKE UPDATE ON public.communities FROM authenticated;
GRANT UPDATE (name, comment) ON public.communities TO authenticated;

REVOKE INSERT, UPDATE ON public.community_rules FROM authenticated;
GRANT
  INSERT (
    id, community_id,
    name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled,
    other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name,
    rate, notes
  ),
  UPDATE (
    name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled,
    other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name,
    rate, notes
  )
  ON public.community_rules TO authenticated;

-- 再発行は差し替えなので、UPDATE は要らない
REVOKE INSERT, UPDATE ON public.community_invite_codes FROM authenticated;
GRANT INSERT (id, community_id, code, expires_at, created_by) ON public.community_invite_codes TO authenticated;

REVOKE INSERT, UPDATE ON public.tournaments FROM authenticated;
GRANT
  INSERT (
    id, community_id,
    held_on, name, memo,
    adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title,
    adjustment_points_4_title, adjustment_points_5_title
  ),
  UPDATE (
    held_on, name, memo,
    adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title,
    adjustment_points_4_title, adjustment_points_5_title
  )
  ON public.tournaments TO authenticated;

REVOKE INSERT, UPDATE ON public.tournament_rules FROM authenticated;
GRANT
  INSERT (
    id, tournament_id,
    name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled,
    other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name,
    rate, notes
  ),
  UPDATE (
    name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled,
    other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name,
    rate, notes
  )
  ON public.tournament_rules TO authenticated;

REVOKE INSERT, UPDATE ON public.tournament_participants FROM authenticated;
GRANT
  INSERT (id, tournament_id, user_id, guest_display_name),
  UPDATE (guest_display_name)
  ON public.tournament_participants TO authenticated;

REVOKE INSERT, UPDATE ON public.tournament_point_adjustments FROM authenticated;
GRANT
  INSERT (
    id, tournament_participant_id,
    adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5
  ),
  UPDATE (
    adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5
  )
  ON public.tournament_point_adjustments TO authenticated;

REVOKE INSERT, UPDATE ON public.matches FROM authenticated;
GRANT
  INSERT (
    id, tournament_id,
    tournament_rule_id, manual_points_1_title, manual_points_2_title, manual_points_3_title, comment
  ),
  UPDATE (
    tournament_rule_id, manual_points_1_title, manual_points_2_title, manual_points_3_title, comment
  )
  ON public.matches TO authenticated;

REVOKE INSERT, UPDATE ON public.match_results FROM authenticated;
GRANT
  INSERT (
    id, match_id, tournament_participant_id,
    seat, score, base_points, uma_points, tobi_points, yakitori_points,
    other_points_1, other_points_2, other_points_3, other_points_4, other_points_5,
    manual_points_1, manual_points_2, manual_points_3, points, rank
  ),
  UPDATE (
    seat, score, base_points, uma_points, tobi_points, yakitori_points,
    other_points_1, other_points_2, other_points_3, other_points_4, other_points_5,
    manual_points_1, manual_points_2, manual_points_3, points, rank
  )
  ON public.match_results TO authenticated;
