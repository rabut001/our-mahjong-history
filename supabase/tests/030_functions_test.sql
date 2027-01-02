BEGIN;
\ir helpers.inc
SELECT no_plan();
SELECT omh_test.seed_standard();

SELECT ok(
  (SELECT bool_and(prosecdef AND array_to_string(proconfig, ',') LIKE '%search_path=%')
   FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE (n.nspname = 'private' AND p.proname IN (
     'is_community_member', 'check_api_request', 'trg_append_activity_log'
   ))
      OR (n.nspname = 'public' AND p.proname IN (
        'create_community', 'join_community', 'leave_community', 'withdraw_account',
        'issue_invite_code', 'get_own_profile', 'decide_display_name'
      ))),
  'M-06'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN unnest(COALESCE(p.proargnames, '{}')) a ON true
    WHERE n.nspname IN ('public', 'private')
      AND p.proname IN (
        'create_community', 'join_community', 'leave_community', 'withdraw_account',
        'issue_invite_code', 'get_own_profile', 'decide_display_name', 'is_community_member', 'check_api_request'
      )
      AND lower(a) IN ('user_id', 'auth_user_id', 'uid', 'p_user_id', 'p_auth_user_id', 'p_uid')
  )
  AND (
    SELECT count(*) = 2 AND bool_and(p.prosrc ~* 'auth\.uid\s*\(')
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private' AND p.proname IN ('is_community_member', 'check_api_request')
  )
  AND (
    SELECT bool_and(p.prosrc ~* 'auth\.uid\s*\(')
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'create_community', 'join_community', 'leave_community', 'withdraw_account',
        'issue_invite_code', 'get_own_profile', 'decide_display_name'
      )
  ),
  'M-10'
);
SELECT ok(
  (SELECT count(*) = 3
     AND bool_and(NOT p.prosecdef AND array_to_string(p.proconfig, ',') LIKE '%search_path=%')
   FROM pg_proc p
   JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname IN ('save_match', 'save_point_adjustments', 'delete_tournament')),
  'M-12'
);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT is(
  private.is_community_member(omh_test.community_1()),
  true,
  'F-helper-01'
);
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT is(private.is_community_member(omh_test.community_1()), false, 'F-helper-02');
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT is(private.is_community_member(omh_test.community_1()), false, 'F-helper-03');
RESET ROLE;

-- save_match: 結果 4 件（東 A、南 C、西 L、北は引数）。0 以外の値を列ごとに変えて、取り違えを見つける
CREATE FUNCTION omh_test.match_results_json(
  north uuid DEFAULT omh_test.part_t(),
  north_seat text DEFAULT 'north',
  north_score bigint DEFAULT 10000
)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_agg(jsonb_build_object(
    'tournament_participant_id', v.participant, 'seat', v.seat, 'score', v.score,
    'base_points', 1.5, 'uma_points', 2, 'tobi_points', 3, 'yakitori_points', 4,
    'other_points_1', 5, 'other_points_2', 6, 'other_points_3', 7,
    'other_points_4', 8, 'other_points_5', 9,
    'manual_points_1', 10, 'manual_points_2', 11, 'manual_points_3', 12,
    'points', 13.5, 'rank', v.rank
  ))
  FROM (VALUES
    (omh_test.part_a(), 'east', 40000::bigint, 1),
    (omh_test.part_c(), 'south', 30000, 2),
    (omh_test.part_l(), 'west', 20000, 3),
    (north, north_seat, north_score, 4)
  ) AS v (participant, seat, score, rank)
$$;

-- 試合と結果の全列。前後の比較に使う
CREATE FUNCTION omh_test.match_snapshot(target uuid)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_object(
    'match', (SELECT to_jsonb(m) FROM public.matches m WHERE m.id = target),
    'results', (
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.seat)
      FROM public.match_results r WHERE r.match_id = target
    )
  )
$$;

INSERT INTO public.tournaments (id, community_id, held_on, name)
VALUES ('e0000000-0000-4000-8000-0000000000a1', omh_test.community_1(), DATE '2026-08-02', '別の大会');
SELECT omh_test.insert_tournament_rule(
  'f0000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a1', '別の大会のルール'
);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
CREATE TEMP TABLE omh_saved_match ON COMMIT DROP AS
SELECT public.save_match(
  omh_test.tournament_1(), omh_test.t_rule_free(), omh_test.match_results_json(),
  manual_points_2_title => '席替え'
) AS id;
RESET ROLE;
SELECT results_eq(
  $q$SELECT m.tournament_id, m.tournament_rule_id, m.comment,
       m.manual_points_1_title, m.manual_points_2_title, m.manual_points_3_title
     FROM public.matches m JOIN omh_saved_match s ON s.id = m.id$q$,
  $q$VALUES (omh_test.tournament_1(), omh_test.t_rule_free(), NULL::text, NULL::text, '席替え'::text, NULL::text)$q$,
  'F-save_match-01 match'
);
SELECT is(
  (SELECT count(*)::int FROM public.matches WHERE tournament_id = omh_test.tournament_1()),
  2,
  'F-save_match-01 one more match'
);
SELECT is(
  (SELECT jsonb_agg(to_jsonb(r) - ARRAY['id', 'match_id', 'created_at', 'updated_at'] ORDER BY r.seat)
   FROM public.match_results r JOIN omh_saved_match s ON s.id = r.match_id),
  omh_test.match_results_json(),
  'F-save_match-01 results'
);

UPDATE public.matches SET comment = '前のコメント', created_at = now() - interval '1 day'
WHERE id = omh_test.match_1();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT is(
  public.save_match(
    omh_test.tournament_1(), omh_test.t_rule_free(),
    omh_test.match_results_json(omh_test.part_guest()),
    match_id => omh_test.match_1(),
    manual_points_1_title => '席順'
  ),
  omh_test.match_1(),
  'F-save_match-02'
);
RESET ROLE;
SELECT results_eq(
  format($q$SELECT tournament_rule_id, comment, manual_points_1_title, created_at
     FROM public.matches WHERE id = %L$q$, omh_test.match_1()),
  $q$VALUES (omh_test.t_rule_free(), NULL::text, '席順'::text, now() - interval '1 day')$q$,
  'F-save_match-02 match'
);
SELECT is(
  (SELECT jsonb_agg(to_jsonb(r) - ARRAY['id', 'match_id', 'created_at', 'updated_at'] ORDER BY r.seat)
   FROM public.match_results r WHERE r.match_id = omh_test.match_1()),
  omh_test.match_results_json(omh_test.part_guest()),
  'F-save_match-02 results'
);

-- ここから先は失敗だけ。最後まで、試合の数と match_1 の中身が変わらない
CREATE TEMP TABLE omh_before ON COMMIT DROP AS
SELECT
  omh_test.match_snapshot(omh_test.match_1()) AS snapshot,
  (SELECT count(*) FROM public.matches) AS matches,
  (SELECT count(*) FROM public.match_results) AS results;

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json('11000000-0000-4000-8000-0000000000ff'))$q$,
  'P0001', NULL, 'F-save_match-03'
);
RESET ROLE;
SELECT results_eq(
  'SELECT (SELECT count(*) FROM public.matches), (SELECT count(*) FROM public.match_results)',
  'SELECT matches, results FROM omh_before',
  'F-save_match-03 nothing left'
);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json('11000000-0000-4000-8000-0000000000ff'),
    omh_test.match_1(), '失敗')$q$,
  'P0001', NULL, 'F-save_match-04'
);
RESET ROLE;
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-04 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json(north_seat => 'east'), omh_test.match_1(), '失敗')$q$,
  '23505', NULL, 'F-save_match-05'
);
RESET ROLE;
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-05 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json(north_score => 9999999999), omh_test.match_1(), '失敗')$q$,
  '22003', NULL, 'F-save_match-06'
);
RESET ROLE;
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-06 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), 'f0000000-0000-4000-8000-0000000000a1',
    omh_test.match_results_json(), omh_test.match_1(), '失敗')$q$,
  '23503', NULL, 'F-save_match-07'
);
RESET ROLE;
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-07 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match('e0000000-0000-4000-8000-0000000000a1', 'f0000000-0000-4000-8000-0000000000a1',
    omh_test.match_results_json(), omh_test.match_1(), '失敗')$q$,
  'P0002', NULL, 'F-save_match-08'
);
RESET ROLE;
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-08 unchanged');

SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(), omh_test.match_results_json())$q$,
  '42501', NULL, 'F-save_match-09 B'
);
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json(), omh_test.match_1(), '失敗')$q$,
  'P0002', NULL, 'F-save_match-10 B'
);
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(), omh_test.match_results_json())$q$,
  '42501', NULL, 'F-save_match-09 L'
);
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json(), omh_test.match_1(), '失敗')$q$,
  'P0002', NULL, 'F-save_match-10 L'
);
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE anon;
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(), omh_test.match_results_json())$q$,
  '42501', NULL, 'F-save_match-11 create'
);
SELECT throws_ok(
  $q$SELECT public.save_match(omh_test.tournament_1(), omh_test.t_rule_used(),
    omh_test.match_results_json(), omh_test.match_1(), '失敗')$q$,
  '42501', NULL, 'F-save_match-11 update'
);
RESET ROLE;
SELECT results_eq(
  'SELECT (SELECT count(*) FROM public.matches), (SELECT count(*) FROM public.match_results)',
  'SELECT matches, results FROM omh_before',
  'F-save_match-09 / 11 no match added'
);
SELECT is(omh_test.match_snapshot(omh_test.match_1()), (SELECT snapshot FROM omh_before), 'F-save_match-10 / 11 unchanged');

-- save_point_adjustments / delete_tournament
-- 大会と配下の全列。前後の比較に使う
CREATE FUNCTION omh_test.tournament_snapshot(target uuid)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_object(
    'tournament', (SELECT to_jsonb(t) FROM public.tournaments t WHERE t.id = target),
    'rules', (
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id)
      FROM public.tournament_rules r WHERE r.tournament_id = target
    ),
    'participants', (
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id)
      FROM public.tournament_participants p WHERE p.tournament_id = target
    ),
    'adjustments', (
      SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id)
      FROM public.tournament_point_adjustments a
      JOIN public.tournament_participants p ON p.id = a.tournament_participant_id
      WHERE p.tournament_id = target
    ),
    'matches', (
      SELECT jsonb_agg(omh_test.match_snapshot(m.id) ORDER BY m.id)
      FROM public.matches m WHERE m.tournament_id = target
    )
  )
$$;

CREATE FUNCTION omh_test.adjustment_json(participant uuid, first_points numeric)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_object(
    'tournament_participant_id', participant,
    'adjustment_points_1', first_points, 'adjustment_points_2', 2.5,
    'adjustment_points_3', 3, 'adjustment_points_4', 4, 'adjustment_points_5', 5
  )
$$;

-- 別の大会にも、参加者・試合・結果・修正ポイントを入れる
INSERT INTO public.tournament_participants (id, tournament_id, guest_display_name) VALUES
  ('11000000-0000-4000-8000-0000000000a1', 'e0000000-0000-4000-8000-0000000000a1', '別の大会のゲスト'),
  ('11000000-0000-4000-8000-0000000000a2', 'e0000000-0000-4000-8000-0000000000a1', '修正ポイントなし');
INSERT INTO public.tournament_point_adjustments (
  tournament_participant_id,
  adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5
) VALUES ('11000000-0000-4000-8000-0000000000a1', 1, 0, 0, 0, 0);
INSERT INTO public.matches (id, tournament_id, tournament_rule_id) VALUES (
  '12000000-0000-4000-8000-0000000000a1',
  'e0000000-0000-4000-8000-0000000000a1', 'f0000000-0000-4000-8000-0000000000a1'
);
SELECT omh_test.insert_match_result(
  '13000000-0000-4000-8000-0000000000a1', '12000000-0000-4000-8000-0000000000a1',
  '11000000-0000-4000-8000-0000000000a1', 'east'
);

UPDATE public.tournaments
SET adjustment_points_1_title = '前の1', adjustment_points_2_title = '前の2'
WHERE id = omh_test.tournament_1();
INSERT INTO public.tournament_point_adjustments (
  tournament_participant_id,
  adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5
) VALUES (omh_test.part_guest(), 7, 0, 0, 0, 0);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $q$SELECT public.save_point_adjustments(
    omh_test.tournament_1(),
    jsonb_build_array(
      omh_test.adjustment_json(omh_test.part_a(), -1.5),
      omh_test.adjustment_json(omh_test.part_c(), 10)
    ),
    adjustment_points_2_title => '席順')$q$,
  'F-save_point_adjustments-01'
);
RESET ROLE;
SELECT results_eq(
  $q$SELECT adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title,
       adjustment_points_4_title, adjustment_points_5_title
     FROM public.tournaments WHERE id = omh_test.tournament_1()$q$,
  $q$VALUES (NULL::text, '席順'::text, NULL::text, NULL::text, NULL::text)$q$,
  'F-save_point_adjustments-01 titles'
);
SELECT results_eq(
  $q$SELECT a.tournament_participant_id, a.adjustment_points_1, a.adjustment_points_2,
       a.adjustment_points_3, a.adjustment_points_4, a.adjustment_points_5
     FROM public.tournament_point_adjustments a
     JOIN public.tournament_participants p ON p.id = a.tournament_participant_id
     WHERE p.tournament_id = omh_test.tournament_1()
     ORDER BY a.tournament_participant_id$q$,
  $q$VALUES
     (omh_test.part_a(), -1.5, 2.5, 3::numeric, 4::numeric, 5::numeric),
     (omh_test.part_c(), 10, 2.5, 3, 4, 5),
     (omh_test.part_guest(), 7, 0, 0, 0, 0)$q$,
  'F-save_point_adjustments-01 values'
);

-- ここから F-delete_tournament-04 までは失敗だけ。2 つの大会の中身が変わらない
CREATE TEMP TABLE omh_before_tournament ON COMMIT DROP AS
SELECT
  omh_test.tournament_snapshot(omh_test.tournament_1()) AS snapshot,
  omh_test.tournament_snapshot('e0000000-0000-4000-8000-0000000000a1') AS other;
CREATE FUNCTION omh_test.tournaments_unchanged(description text)
RETURNS SETOF text
LANGUAGE sql
AS $$
  SELECT is(
    jsonb_build_array(
      omh_test.tournament_snapshot(omh_test.tournament_1()),
      omh_test.tournament_snapshot('e0000000-0000-4000-8000-0000000000a1')
    ),
    (SELECT jsonb_build_array(snapshot, other) FROM omh_before_tournament),
    description
  )
$$;

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(), jsonb_build_array(
    omh_test.adjustment_json(omh_test.part_a(), 99),
    omh_test.adjustment_json('11000000-0000-4000-8000-0000000000ff', 99)), '失敗')$q$,
  'P0002', NULL, 'F-save_point_adjustments-02'
);
RESET ROLE;
SELECT omh_test.tournaments_unchanged('F-save_point_adjustments-02 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(), jsonb_build_array(
    omh_test.adjustment_json(omh_test.part_a(), 99),
    omh_test.adjustment_json('11000000-0000-4000-8000-0000000000a2', 99)), '失敗')$q$,
  'P0002', NULL, 'F-save_point_adjustments-03'
);
RESET ROLE;
SELECT omh_test.tournaments_unchanged('F-save_point_adjustments-03 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(), jsonb_build_array(
    omh_test.adjustment_json(omh_test.part_a(), 99),
    omh_test.adjustment_json(omh_test.part_c(), NULL)), '失敗')$q$,
  '23502', NULL, 'F-save_point_adjustments-04'
);
RESET ROLE;
SELECT omh_test.tournaments_unchanged('F-save_point_adjustments-04 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments('e0000000-0000-4000-8000-0000000000ff', '[]')$q$,
  'P0002', NULL, 'F-save_point_adjustments-05'
);
SELECT throws_ok(
  $q$SELECT public.delete_tournament('e0000000-0000-4000-8000-0000000000ff')$q$,
  'P0002', NULL, 'F-delete_tournament-03'
);
RESET ROLE;

SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(),
    jsonb_build_array(omh_test.adjustment_json(omh_test.part_a(), 99)), '失敗')$q$,
  'P0002', NULL, 'F-save_point_adjustments-06 B'
);
SELECT throws_ok(
  $q$SELECT public.delete_tournament(omh_test.tournament_1())$q$,
  'P0002', NULL, 'F-delete_tournament-01 B'
);
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(),
    jsonb_build_array(omh_test.adjustment_json(omh_test.part_a(), 99)), '失敗')$q$,
  'P0002', NULL, 'F-save_point_adjustments-06 L'
);
SELECT throws_ok(
  $q$SELECT public.delete_tournament(omh_test.tournament_1())$q$,
  'P0002', NULL, 'F-delete_tournament-01 L'
);
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE anon;
SELECT throws_ok(
  $q$SELECT public.save_point_adjustments(omh_test.tournament_1(),
    jsonb_build_array(omh_test.adjustment_json(omh_test.part_a(), 99)), '失敗')$q$,
  '42501', NULL, 'F-save_point_adjustments-07'
);
SELECT throws_ok(
  $q$SELECT public.delete_tournament(omh_test.tournament_1())$q$,
  '42501', NULL, 'F-delete_tournament-02'
);
RESET ROLE;
SELECT omh_test.tournaments_unchanged(
  'F-save_point_adjustments-05〜07 / F-delete_tournament-01〜03 unchanged'
);

-- 最後の大会の行だけ消せなくして、先に消した分も戻ることを見る
CREATE FUNCTION omh_test.reject_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'テスト用の失敗';
END;
$$;
CREATE TRIGGER trg_omh_test_reject_delete
  BEFORE DELETE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION omh_test.reject_delete();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.delete_tournament(omh_test.tournament_1())$q$,
  'P0001', 'テスト用の失敗', 'F-delete_tournament-04'
);
RESET ROLE;
DROP TRIGGER trg_omh_test_reject_delete ON public.tournaments;
SELECT omh_test.tournaments_unchanged('F-delete_tournament-04 unchanged');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $q$SELECT public.delete_tournament('e0000000-0000-4000-8000-0000000000a1')$q$,
  'F-delete_tournament-05'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.tournaments WHERE id = 'e0000000-0000-4000-8000-0000000000a1')
  + (SELECT count(*)::int FROM public.tournament_rules WHERE tournament_id = 'e0000000-0000-4000-8000-0000000000a1')
  + (SELECT count(*)::int FROM public.tournament_participants WHERE tournament_id = 'e0000000-0000-4000-8000-0000000000a1')
  + (SELECT count(*)::int FROM public.tournament_point_adjustments WHERE tournament_participant_id = '11000000-0000-4000-8000-0000000000a1')
  + (SELECT count(*)::int FROM public.matches WHERE tournament_id = 'e0000000-0000-4000-8000-0000000000a1')
  + (SELECT count(*)::int FROM public.match_results WHERE match_id = '12000000-0000-4000-8000-0000000000a1'),
  0,
  'F-delete_tournament-05 all gone'
);
SELECT is(
  omh_test.tournament_snapshot(omh_test.tournament_1()),
  (SELECT snapshot FROM omh_before_tournament),
  'F-delete_tournament-05 other tournament kept'
);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
CREATE TEMP TABLE omh_created_community ON COMMIT DROP AS
SELECT public.create_community('新規グループ') AS id;
SELECT is(
  (SELECT id FROM omh_created_community),
  (SELECT id FROM public.communities WHERE name = '新規グループ'),
  'F-create-01'
);
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships m
   JOIN public.communities c ON c.id = m.community_id
   WHERE c.name = '新規グループ'),
  1,
  'F-create-01 sole member'
);
SELECT throws_ok(
  $q$INSERT INTO public.communities (name) VALUES ('直接')$q$,
  '42501',
  NULL,
  'F-create-03'
);
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($q$SELECT public.create_community('x')$q$, '42501', NULL, 'F-create-02');
RESET ROLE;

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships
   WHERE community_id = (
     SELECT id FROM public.communities WHERE name = '新規グループ'
   ) AND user_id = omh_test.profile_a()),
  1,
  'F-create-04'
);
RESET ROLE;

-- get_own_profile
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT results_eq(
  'SELECT * FROM public.get_own_profile()',
  $q$VALUES (omh_test.profile_a(), 'A', NULL::text, NULL::text, NULL::timestamptz)$q$,
  'F-own-01'
);
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT is((SELECT array_agg(id) FROM public.get_own_profile()), ARRAY[omh_test.profile_l()], 'F-own-02');
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE anon;
SELECT throws_ok('SELECT * FROM public.get_own_profile()', '42501', NULL, 'F-own-04');
RESET ROLE;

-- decide_display_name。終わったら、A と C の名前と印を戻す
CREATE FUNCTION omh_test.name_and_mark(id uuid)
RETURNS text
LANGUAGE sql
AS $$
  SELECT p.display_name || ' ' || coalesce(p.display_name_decided_at::text, '空')
  FROM public.profiles p WHERE p.id = name_and_mark.id
$$;
CREATE TEMP TABLE profiles_before ON COMMIT DROP AS SELECT * FROM public.profiles;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.decide_display_name('決めた名前')$q$, 'F-name-01');
RESET ROLE;
SELECT is(omh_test.name_and_mark(omh_test.profile_a()), '決めた名前 ' || now(), 'F-name-01 名前と印');
SELECT results_eq(
  'SELECT * FROM public.profiles WHERE id <> omh_test.profile_a() ORDER BY id',
  'SELECT * FROM profiles_before WHERE id <> omh_test.profile_a() ORDER BY id',
  'F-name-01 ほかの人は変わらない'
);
UPDATE public.profiles SET display_name_decided_at = '2026-01-01 00:00:00+00' WHERE id = omh_test.profile_a();
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.decide_display_name('次の名前')$q$, 'F-name-02');
RESET ROLE;
SELECT is(
  omh_test.name_and_mark(omh_test.profile_a()), '次の名前 ' || '2026-01-01 00:00:00+00'::timestamptz, 'F-name-02 名前と印'
);

SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT throws_ok(format('SELECT public.decide_display_name(%L)', v.name), v.code, NULL, 'F-name-03 ' || v.label)
FROM (VALUES
  ('', '23514', '空'),
  (E'\u200b', '23514', 'ゼロ幅の文字だけ'),
  (repeat('あ', 51), '23514', '51 文字'),
  ('退会済みユーザ', '23514', '退会した人の表示名'),
  (NULL, '23502', 'NULL')
) AS v (name, code, label);
RESET ROLE;
SELECT is(omh_test.name_and_mark(omh_test.profile_c()), 'C 空', 'F-name-03 名前と印');
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $q$UPDATE public.profiles SET display_name = '直接' WHERE id = omh_test.profile_c()$q$, 'F-name-04'
);
RESET ROLE;
SELECT is(omh_test.name_and_mark(omh_test.profile_c()), '直接 空', 'F-name-04 名前と印');
UPDATE public.profiles p
SET display_name = b.display_name, display_name_decided_at = b.display_name_decided_at
FROM profiles_before b
WHERE b.id = p.id AND p.id IN (omh_test.profile_a(), omh_test.profile_c());

SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE anon;
SELECT throws_ok($q$SELECT public.decide_display_name('X')$q$, '42501', NULL, 'F-name-06');
RESET ROLE;

-- issue_invite_code。終わったら、グループ 1 のコードを ABCDEFGHJK に戻す
CREATE FUNCTION omh_test.invite()
RETURNS public.community_invite_codes
LANGUAGE sql
AS $$ SELECT i FROM public.community_invite_codes i WHERE i.community_id = omh_test.community_1() $$;
DELETE FROM public.community_invite_codes WHERE community_id = omh_test.community_1();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  format('SELECT public.issue_invite_code(%L)', omh_test.community_1()), 'F-issue-01'
);
RESET ROLE;
SELECT matches((omh_test.invite()).code, '^[0-9A-HJKMNP-TV-Z]{10}$', 'F-issue-01 code');
SELECT is((omh_test.invite()).created_by, omh_test.profile_a(), 'F-issue-01 created_by');
SELECT is(
  timezone('Asia/Tokyo', (omh_test.invite()).expires_at),
  (timezone('Asia/Tokyo', now()))::date + 7 + time '12:00',
  'F-issue-01 expires_at'
);
CREATE TEMP TABLE issued AS SELECT (omh_test.invite()).*;
GRANT SELECT ON issued TO authenticated;
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT is(public.join_community((SELECT code FROM issued)), omh_test.community_1(), 'F-issue-01 join');
SELECT public.leave_community(omh_test.community_1());
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  format('SELECT public.issue_invite_code(%L)', omh_test.community_1()), 'F-issue-02'
);
RESET ROLE;
SELECT isnt((omh_test.invite()).code, (SELECT code FROM issued), 'F-issue-02 code');
SELECT is((omh_test.invite()).created_by, omh_test.profile_c(), 'F-issue-02 created_by');
SELECT is(
  (SELECT count(*)::int FROM public.community_invite_codes WHERE community_id = omh_test.community_1()),
  1,
  'F-issue-02 one row'
);
TRUNCATE issued;
INSERT INTO issued SELECT (omh_test.invite()).*;
CREATE FUNCTION omh_test.cannot_issue(community uuid, name text)
RETURNS text
LANGUAGE sql
AS $$
  SELECT throws_ok(
    format('SELECT public.issue_invite_code(%L)', community),
    '42501', '招待コードを発行できるのは所属メンバーだけです', name
  )
$$;
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT omh_test.cannot_issue(omh_test.community_1(), 'F-issue-03 B');
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT omh_test.cannot_issue(omh_test.community_1(), 'F-issue-03 L');
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT omh_test.cannot_issue('c0000000-0000-4000-8000-0000000000ff', 'F-issue-04');
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE anon;
SELECT throws_ok(
  format('SELECT public.issue_invite_code(%L)', omh_test.community_1()), '42501', NULL, 'F-issue-05'
);
RESET ROLE;
SELECT results_eq(
  'SELECT (omh_test.invite()).*', 'SELECT * FROM issued', 'F-issue-03 unchanged'
);
UPDATE public.community_invite_codes
SET code = 'ABCDEFGHJK', expires_at = now() + interval '1 day'
WHERE community_id = omh_test.community_1();

SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT is(
  public.join_community('ABCDEFGHJK'),
  omh_test.community_1(),
  'F-join-01'
);
SELECT is(
  public.join_community('ABCDEFGHJK'),
  omh_test.community_1(),
  'F-join-02'
);
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships
   WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_b()),
  1,
  'F-join-02 no extra row'
);
SELECT throws_ok($q$SELECT public.join_community('ZZZZZZZZZZ')$q$, 'P0002', NULL, 'F-join-04');
SELECT throws_ok($q$SELECT public.join_community('short')$q$, 'P0002', NULL, 'F-join-05');
SELECT is(
  public.join_community('abcdefghjk'),
  omh_test.community_1(),
  'F-join-06 lower'
);
RESET ROLE;
SELECT omh_test.set_auth(NULL);
INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000e6', '別名');
INSERT INTO public.community_memberships (community_id, user_id)
VALUES ('c0000000-0000-4000-8000-0000000000e6', omh_test.profile_a());
INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by)
VALUES (
  'c0000000-0000-4000-8000-0000000000e6',
  '01CDEFGHJK',
  now() + interval '7 days',
  omh_test.profile_a()
);
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT is(
  public.join_community('oicdefghjk'),
  'c0000000-0000-4000-8000-0000000000e6'::uuid,
  'F-join-06 aliases'
);
SELECT throws_ok(
  format(
    $q$INSERT INTO public.community_memberships (community_id, user_id) VALUES (%L, %L)$q$,
    omh_test.community_1(),
    omh_test.profile_b()
  ),
  '42501',
  NULL,
  'F-join-08'
);
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($q$SELECT public.join_community('ABCDEFGHJK')$q$, '42501', NULL, 'F-join-07');
RESET ROLE;

RESET ROLE;
SELECT omh_test.set_auth(NULL);
INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000e3', '期限当日');
INSERT INTO public.community_memberships (community_id, user_id)
VALUES ('c0000000-0000-4000-8000-0000000000e3', omh_test.profile_a());
INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by)
VALUES (
  'c0000000-0000-4000-8000-0000000000e3',
  'T0DAY12345',
  ((timezone('Asia/Tokyo', now()))::date + time '00:00:00') AT TIME ZONE 'Asia/Tokyo',
  omh_test.profile_a()
);
INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000e9', '期限切れ');
INSERT INTO public.community_memberships (community_id, user_id)
VALUES ('c0000000-0000-4000-8000-0000000000e9', omh_test.profile_a());
INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by)
VALUES (
  'c0000000-0000-4000-8000-0000000000e9',
  'XPRD000001',
  now() - interval '2 days',
  omh_test.profile_a()
);

SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT is(
  public.join_community('T0DAY12345'),
  'c0000000-0000-4000-8000-0000000000e3'::uuid,
  'F-join-03'
);
SELECT throws_ok($q$SELECT public.join_community('XPRD000001')$q$, 'P0002', NULL, 'F-join-09');
RESET ROLE;

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
DELETE FROM public.community_memberships
WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_c();
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.join_community('ABCDEFGHJK')$q$,
  'P0002',
  '招待コードが無効です',
  'F-join-10'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships
   WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_c()),
  0,
  'F-join-10 not a member'
);
-- 以降のケース用に C を戻す
INSERT INTO public.community_memberships (community_id, user_id)
VALUES (omh_test.community_1(), omh_test.profile_c());

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  format($q$SELECT public.leave_community(%L)$q$, omh_test.community_1()),
  'F-leave-01'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships
   WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_a()),
  0,
  'F-leave-01 A gone'
);
SELECT is((SELECT count(*)::int FROM public.communities WHERE id = omh_test.community_1()), 1, 'F-leave-01 community remains');
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.tournaments WHERE community_id = omh_test.community_1()),
  0,
  'F-leave-01 cannot read'
);
RESET ROLE;
INSERT INTO public.community_memberships (community_id, user_id)
VALUES (omh_test.community_1(), omh_test.profile_a());

RESET ROLE;
DELETE FROM public.community_memberships
WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_b();
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  format($q$SELECT public.leave_community(%L)$q$, omh_test.community_1()),
  'P0002',
  NULL,
  'F-leave-03'
);
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships WHERE user_id = omh_test.profile_b() AND community_id = omh_test.community_2()),
  1,
  'F-leave-05 B remains in own group'
);
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  format($q$SELECT public.leave_community(%L)$q$, omh_test.community_2()),
  'P0002',
  NULL,
  'F-leave-05 A cannot remove B'
);
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok(
  format($q$SELECT public.leave_community(%L)$q$, omh_test.community_1()),
  '42501',
  NULL,
  'F-leave-04'
);
RESET ROLE;

DELETE FROM public.community_memberships
WHERE community_id = omh_test.community_1() AND user_id = omh_test.profile_c();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  format($q$SELECT public.leave_community(%L)$q$, omh_test.community_1()),
  'F-leave-02'
);
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.communities WHERE id = omh_test.community_1()), 0, 'F-leave-02 gone');

-- withdraw: 新しいグループで C を残す
INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000d1', '退会用');
INSERT INTO public.community_memberships (community_id, user_id) VALUES
  ('c0000000-0000-4000-8000-0000000000d1', omh_test.profile_a()),
  ('c0000000-0000-4000-8000-0000000000d1', omh_test.profile_c());
INSERT INTO public.tournaments (id, community_id, held_on, name)
VALUES ('e0000000-0000-4000-8000-0000000000d1', 'c0000000-0000-4000-8000-0000000000d1', DATE '2026-08-01', '退会大会');
INSERT INTO public.tournament_participants (tournament_id, user_id)
VALUES ('e0000000-0000-4000-8000-0000000000d1', omh_test.profile_a());
UPDATE public.profiles
SET comment = '残すな', avatar_url = 'https://example.com/a.png'
WHERE id = omh_test.profile_a();

-- F-withdraw-08: Auth を消せなければ、退会の全体が取り消される
CREATE FUNCTION omh_test.fail_auth_delete() RETURNS trigger LANGUAGE plpgsql
  AS $$ BEGIN RAISE EXCEPTION 'テスト用の失敗' USING ERRCODE = 'P0001'; END $$;
CREATE TRIGGER omh_test_fail_auth_delete BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION omh_test.fail_auth_delete();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok($q$SELECT public.withdraw_account()$q$, 'P0001', 'テスト用の失敗', 'F-withdraw-08');
RESET ROLE;
SELECT is(
  (SELECT (auth_user_id, display_name, comment, withdrawn_at)::text FROM public.profiles WHERE id = omh_test.profile_a()),
  (omh_test.auth_a(), 'A', '残すな', NULL::timestamptz)::text,
  'F-withdraw-08 still active'
);
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships
   WHERE user_id = omh_test.profile_a() AND community_id = 'c0000000-0000-4000-8000-0000000000d1'),
  1,
  'F-withdraw-08 membership remains'
);
DROP TRIGGER omh_test_fail_auth_delete ON auth.users;

INSERT INTO auth.sessions (id, user_id, created_at, updated_at, aal)
VALUES ('5e000000-0000-4000-8000-0000000000d1', omh_test.auth_a(), now(), now(), 'aal1');
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'F-withdraw-01');
RESET ROLE;
SELECT is((SELECT display_name FROM public.profiles WHERE id = omh_test.profile_a()), '退会済みユーザ', 'F-withdraw-01 name');
SELECT is((SELECT auth_user_id FROM public.profiles WHERE id = omh_test.profile_a()), NULL, 'F-withdraw-01 auth');
SELECT isnt((SELECT withdrawn_at FROM public.profiles WHERE id = omh_test.profile_a()), NULL, 'F-withdraw-01 withdrawn_at');
SELECT is((SELECT comment FROM public.profiles WHERE id = omh_test.profile_a()), NULL, 'F-withdraw-01 comment');
SELECT is((SELECT avatar_url FROM public.profiles WHERE id = omh_test.profile_a()), NULL, 'F-withdraw-01 avatar');
SELECT is((SELECT count(*)::int FROM public.get_own_profile()), 0, 'F-own-03');
SELECT throws_ok($q$SELECT public.decide_display_name('X')$q$, '42501', NULL, 'F-name-05');
SELECT is(
  (SELECT count(*)::int FROM public.community_memberships WHERE user_id = omh_test.profile_a()),
  0,
  'F-withdraw-01 memberships gone'
);
SELECT is(
  (SELECT user_id FROM public.tournament_participants WHERE tournament_id = 'e0000000-0000-4000-8000-0000000000d1' LIMIT 1),
  omh_test.profile_a(),
  'F-withdraw-01 participant remains'
);
SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT is(
  (SELECT display_name FROM public.profiles WHERE id = omh_test.profile_a()),
  '退会済みユーザ',
  'F-withdraw-01 C can read tombstone'
);
RESET ROLE;
SELECT is((SELECT count(*)::int FROM auth.users WHERE id = omh_test.auth_a()), 0, 'F-withdraw-06 auth gone');
SELECT is((SELECT count(*)::int FROM auth.sessions WHERE user_id = omh_test.auth_a()), 0, 'F-withdraw-06 session gone');
SELECT is(
  (SELECT count(*)::int FROM auth.users WHERE id IN (omh_test.auth_b(), omh_test.auth_c(), omh_test.auth_l())),
  3,
  'F-withdraw-06 others remain'
);

INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000d2', '最後退会');
INSERT INTO public.community_memberships (community_id, user_id)
VALUES ('c0000000-0000-4000-8000-0000000000d2', omh_test.profile_c());
SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'F-withdraw-02');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.communities WHERE id = 'c0000000-0000-4000-8000-0000000000d2'), 0, 'F-withdraw-02 group gone');

-- F-withdraw-03: B はグループ2のみ。もう一人のグループを足して最後の1人だけ消える
INSERT INTO public.communities (id, name) VALUES
  ('c0000000-0000-4000-8000-0000000000d3', 'B共有'),
  ('c0000000-0000-4000-8000-0000000000d4', 'B一人');
INSERT INTO public.community_memberships (community_id, user_id) VALUES
  ('c0000000-0000-4000-8000-0000000000d3', omh_test.profile_b()),
  ('c0000000-0000-4000-8000-0000000000d3', omh_test.profile_l()),
  ('c0000000-0000-4000-8000-0000000000d4', omh_test.profile_b());
SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'F-withdraw-03');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public.communities WHERE id = 'c0000000-0000-4000-8000-0000000000d3'), 1, 'F-withdraw-03 shared remains');
SELECT is((SELECT count(*)::int FROM public.communities WHERE id = 'c0000000-0000-4000-8000-0000000000d4'), 0, 'F-withdraw-03 solo gone');

SET LOCAL ROLE anon;
SELECT throws_ok($q$SELECT public.withdraw_account()$q$, '42501', NULL, 'F-withdraw-04');
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SET LOCAL ROLE authenticated;
SELECT throws_ok($q$SELECT public.withdraw_account()$q$, '42501', 'ログインが必要です', 'F-withdraw-04 no sub');
RESET ROLE;

-- F-withdraw-07: 墓石になったのに Auth が残っている 2 人のうち、呼んだ人の分だけ消える
CREATE FUNCTION omh_test.insert_leftover_auth(id uuid, email text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM omh_test.insert_auth_user(id, email, true);
  PERFORM set_config('omh.withdrawing', 'on', true);
  UPDATE public.profiles p
  SET display_name = '退会済みユーザ', comment = NULL, avatar_url = NULL, withdrawn_at = now(), auth_user_id = NULL
  WHERE p.auth_user_id = insert_leftover_auth.id;
  PERFORM set_config('omh.withdrawing', '', true);
END;
$$;
SELECT omh_test.insert_leftover_auth('a0000000-0000-4000-8000-0000000000d1', 'left-1@example.com');
SELECT omh_test.insert_leftover_auth('a0000000-0000-4000-8000-0000000000d2', 'left-2@example.com');
CREATE TEMP TABLE tombstones_before AS SELECT * FROM public.profiles WHERE withdrawn_at IS NOT NULL;
SELECT omh_test.set_auth('a0000000-0000-4000-8000-0000000000d1');
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'F-withdraw-07');
RESET ROLE;
SELECT results_eq(
  $q$SELECT id FROM auth.users
     WHERE id IN ('a0000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d2', omh_test.auth_l())
     ORDER BY id$q$,
  $q$VALUES (omh_test.auth_l()), ('a0000000-0000-4000-8000-0000000000d2'::uuid)$q$,
  'F-withdraw-07 only own auth gone'
);
SELECT set_eq(
  'SELECT * FROM public.profiles WHERE withdrawn_at IS NOT NULL',
  'SELECT * FROM tombstones_before',
  'F-withdraw-07 tombstones unchanged'
);

-- F-withdraw-09: 定期実行などで、自分の Auth がもう消えている
CREATE TEMP TABLE auth_users_before AS SELECT id FROM auth.users;
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'F-withdraw-09');
RESET ROLE;
SELECT set_eq('SELECT id FROM auth.users', 'SELECT id FROM auth_users_before', 'F-withdraw-09 auth unchanged');
SELECT set_eq(
  'SELECT * FROM public.profiles WHERE withdrawn_at IS NOT NULL',
  'SELECT * FROM tombstones_before',
  'F-withdraw-09 tombstones unchanged'
);

-- F-withdraw-05 直接 UPDATE（利用中の L）
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  format($q$UPDATE public.profiles SET withdrawn_at = now(), auth_user_id = NULL, display_name = '退会済みユーザ' WHERE id = %L$q$, omh_test.profile_l()),
  '42501',
  NULL,
  'F-withdraw-05'
);
RESET ROLE;

-- F-authclean: d2 は墓石で、auth.users が残っている。L は利用中
SELECT lives_ok($q$SELECT private.delete_withdrawn_auth_users()$q$, 'F-authclean-01');
SELECT is(
  (SELECT count(*)::int FROM auth.users WHERE id = 'a0000000-0000-4000-8000-0000000000d2'),
  0,
  'F-authclean-01 auth gone'
);
SELECT set_eq(
  'SELECT * FROM public.profiles WHERE withdrawn_at IS NOT NULL',
  'SELECT * FROM tombstones_before',
  'F-authclean-01 tombstones remain'
);
SELECT is(
  (SELECT p.auth_user_id FROM public.profiles p JOIN auth.users u ON u.id = p.auth_user_id
   WHERE p.id = omh_test.profile_l()),
  omh_test.auth_l(),
  'F-authclean-02 active user remains'
);
SELECT throws_ok(
  format($q$DELETE FROM auth.users WHERE id = %L$q$, omh_test.auth_l()),
  '42501',
  NULL,
  'F-authclean-03'
);
SELECT ok(
  NOT has_function_privilege('anon', 'private.delete_withdrawn_auth_users()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.delete_withdrawn_auth_users()', 'EXECUTE'),
  'F-authclean-04'
);
SELECT is(
  (SELECT count(*)::int FROM cron.job
   WHERE jobname = 'delete-withdrawn-auth-users'
     AND schedule = '17 * * * *'
     AND command = 'SELECT private.delete_withdrawn_auth_users()'
     AND username = 'postgres'
     AND active),
  1,
  'F-authclean-05'
);

SELECT * FROM finish();
ROLLBACK;
