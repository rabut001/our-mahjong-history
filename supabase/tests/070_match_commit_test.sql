-- 試合がそろっていること（docs/test-cases.md の C-match_commit-*）。
BEGIN;
SELECT no_plan();
\ir helpers.inc

SELECT omh_test.seed_standard();

CREATE FUNCTION omh_test.rule_all() RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT 'f0000000-0000-4000-8000-0000000000b1'::uuid $$;
CREATE FUNCTION omh_test.rule_none() RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT 'f0000000-0000-4000-8000-0000000000b2'::uuid $$;
CREATE FUNCTION omh_test.rule_sanma() RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT 'f0000000-0000-4000-8000-0000000000b3'::uuid $$;
INSERT INTO public.tournament_rules (
  id, tournament_id, name, player_count, starting_score, return_score, oka_tie_handling,
  uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled,
  other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate
) VALUES
  (omh_test.rule_all(), omh_test.tournament_1(), '枠を全部使う', 4, 25000, 30000, 'split',
    true, 'split', 20, 10, true, true, '一', '二', '三', '四', '五', 0.5),
  (omh_test.rule_none(), omh_test.tournament_1(), '枠を使わない', 4, 25000, 30000, 'split',
    false, NULL, NULL, NULL, false, false, NULL, '', ' ', NULL, NULL, 1),
  (omh_test.rule_sanma(), omh_test.tournament_1(), '三麻', 3, 35000, 40000, 'split',
    false, NULL, NULL, NULL, false, false, NULL, NULL, NULL, NULL, NULL, 0);

-- 結果の 1 件。省いた列は 0
CREATE FUNCTION omh_test.result(
  participant uuid, seat text, score integer, rank integer, points numeric DEFAULT 0, others jsonb DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_object(
    'base_points', 0, 'uma_points', 0, 'tobi_points', 0, 'yakitori_points', 0,
    'other_points_1', 0, 'other_points_2', 0, 'other_points_3', 0, 'other_points_4', 0, 'other_points_5', 0,
    'manual_points_1', 0, 'manual_points_2', 0, 'manual_points_3', 0
  ) || jsonb_build_object(
    'tournament_participant_id', participant, 'seat', seat, 'score', score, 'rank', rank, 'points', points
  ) || others
$$;

-- 順位が 1〜4 の四麻。東の 1 件だけ、値を渡せる
CREATE FUNCTION omh_test.four(east_points numeric DEFAULT 0, east jsonb DEFAULT '{}')
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_array(
    omh_test.result(omh_test.part_a(), 'east', 40000, 1, east_points, east),
    omh_test.result(omh_test.part_c(), 'south', 30000, 2),
    omh_test.result(omh_test.part_l(), 'west', 20000, 3),
    omh_test.result(omh_test.part_t(), 'north', 10000, 4)
  )
$$;

-- SQL を実行し、確定のときと同じ検査をする。次の SQL のために、検査を確定のときへ戻す
CREATE FUNCTION omh_test.commits(query text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE query;
  SET CONSTRAINTS ALL IMMEDIATE;
  SET CONSTRAINTS ALL DEFERRED;
END;
$$;

CREATE FUNCTION omh_test.save(rule uuid, results jsonb, match uuid DEFAULT NULL)
RETURNS void
LANGUAGE sql
AS $$
  SELECT omh_test.commits(format(
    'SELECT public.save_match(%L, %L, %L, %L)', omh_test.tournament_1(), rule, results, match
  ))
$$;

SELECT lives_ok($q$SELECT omh_test.commits('SELECT 1')$q$, '標準フィクスチャの試合はそろっている');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $q$SELECT omh_test.save(omh_test.rule_none(), '[]')$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-01 empty'
);
SELECT throws_ok(
  $q$SELECT omh_test.commits(format(
    'INSERT INTO public.matches (tournament_id, tournament_rule_id) VALUES (%L, %L)',
    omh_test.tournament_1(), omh_test.rule_none()))$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-01 direct insert'
);
SELECT throws_ok(
  $q$SELECT omh_test.save(omh_test.rule_none(), omh_test.four() - 3)$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-01 three'
);
SELECT throws_ok(
  $q$SELECT omh_test.save(omh_test.rule_sanma(), omh_test.four())$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-01 sanma four'
);
SELECT throws_ok(
  $q$SELECT omh_test.commits(format(
    'DELETE FROM public.match_results WHERE match_id = %L AND seat = ''west''', omh_test.match_1()))$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-02 one'
);
SELECT throws_ok(
  $q$SELECT omh_test.commits(format(
    'DELETE FROM public.match_results WHERE match_id = %L', omh_test.match_1()))$q$,
  '23514', '試合結果の件数は、使用ルールの人数と同じであること', 'C-match_commit-02 all'
);
SELECT throws_ok(
  $q$SELECT omh_test.save(omh_test.rule_sanma(), jsonb_build_array(
    omh_test.result(omh_test.part_a(), 'east', 50000, 1),
    omh_test.result(omh_test.part_c(), 'south', 30000, 2),
    omh_test.result(omh_test.part_l(), 'north', 25000, 3)))$q$,
  '23514', '三麻では北家を使わない', 'C-match_commit-03'
);

SELECT throws_ok(
  format($q$SELECT omh_test.save(omh_test.rule_none(), jsonb_build_array(
    omh_test.result(omh_test.part_a(), 'east', %s, %s),
    omh_test.result(omh_test.part_c(), 'south', %s, %s),
    omh_test.result(omh_test.part_l(), 'west', %s, %s),
    omh_test.result(omh_test.part_t(), 'north', %s, %s)))$q$,
    v.scores[1], v.ranks[1], v.scores[2], v.ranks[2], v.scores[3], v.ranks[3], v.scores[4], v.ranks[4]),
  '23514', '順位は、点数の高い順であること', 'C-match_commit-04 ' || v.label
)
FROM (VALUES
  ('swapped', ARRAY[40000, 30000, 20000, 10000], ARRAY[2, 1, 3, 4]),
  ('tied but different', ARRAY[40000, 25000, 25000, 10000], ARRAY[1, 2, 3, 4]),
  ('no gap after a tie', ARRAY[40000, 25000, 25000, 10000], ARRAY[1, 2, 2, 3]),
  ('too large', ARRAY[40000, 30000, 20000, 10000], ARRAY[1, 2, 3, 77])
) AS v (label, scores, ranks);

SELECT throws_ok(
  format('SELECT omh_test.save(omh_test.rule_all(), omh_test.four(%s, ''{"base_points": 10, "tobi_points": 2}''))', v.points),
  '23514', '試合のポイントは、内訳の合計にレートを掛けた値であること', 'C-match_commit-05 ' || v.points
)
FROM (VALUES (6.02), (5.98), (12), (999999)) AS v (points);

SELECT throws_ok(
  format('SELECT omh_test.save(omh_test.rule_none(), omh_test.four(3, ''{"%s": 3}''))', c),
  '23514', '使用ルールで使わない枠の値は 0 であること', 'C-match_commit-06 ' || c
)
FROM unnest(ARRAY[
  'uma_points', 'tobi_points', 'yakitori_points',
  'other_points_1', 'other_points_2', 'other_points_3', 'other_points_4', 'other_points_5'
]) AS c;

-- 東の内訳の合計は 1.5 + 2.5 - 3.5 + 4.5 + 15.5 - 6.3 = 14.2
SELECT lives_ok(
  $q$SELECT omh_test.save(omh_test.rule_all(), jsonb_build_array(
    omh_test.result(omh_test.part_a(), 'east', 50100, 1, 7.1, '{
      "base_points": 1.5, "uma_points": 2.5, "tobi_points": -3.5, "yakitori_points": 4.5,
      "other_points_1": 1.1, "other_points_2": 2.1, "other_points_3": 3.1, "other_points_4": 4.1, "other_points_5": 5.1,
      "manual_points_1": -1.1, "manual_points_2": -2.1, "manual_points_3": -3.1}'),
    omh_test.result(omh_test.part_c(), 'south', 25000, 2, -2.5, '{"base_points": -5}'),
    omh_test.result(omh_test.part_l(), 'west', 25000, 2, -2.5, '{"base_points": -5}'),
    omh_test.result(omh_test.part_t(), 'north', -5000, 4, -17.5, '{"base_points": -35}')))$q$,
  'C-match_commit-07'
);
SELECT lives_ok(
  $q$SELECT omh_test.save(omh_test.rule_sanma(), jsonb_build_array(
    omh_test.result(omh_test.part_a(), 'east', 35000, 1, 0, '{"base_points": 0.1}'),
    omh_test.result(omh_test.part_c(), 'south', 35000, 1),
    omh_test.result(omh_test.part_l(), 'west', 35000, 1)))$q$,
  'C-match_commit-08'
);
SELECT lives_ok(
  $q$SELECT omh_test.save(omh_test.rule_none(), omh_test.four(-3.5, '{"manual_points_2": -3.5}'))$q$,
  'C-match_commit-09'
);
SELECT lives_ok(
  $q$SELECT omh_test.save(omh_test.rule_none(), omh_test.four(
    0.30000000000000004, '{"manual_points_1": 0.1, "manual_points_2": 0.2}'))$q$,
  'C-match_commit-10'
);
RESET ROLE;

-- 前に保存した試合にする。テストは 1 つのトランザクションで、now() が変わらないため
UPDATE public.match_results SET created_at = now() - interval '1 day' WHERE match_id = omh_test.match_1();
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT omh_test.commits(format(
    'UPDATE public.matches SET tournament_rule_id = %L WHERE id = %L', omh_test.t_rule_free(), omh_test.match_1()))$q$,
  '23514', '使用ルールを変えるときは、試合結果も入れ替えること', 'C-match_commit-11'
);
SELECT lives_ok(
  $q$SELECT omh_test.commits(format(
    'UPDATE public.matches SET tournament_rule_id = tournament_rule_id, comment = ''直した'' WHERE id = %L',
    omh_test.match_1()))$q$,
  'C-match_commit-12 same rule'
);
SELECT lives_ok(
  $q$SELECT omh_test.save(omh_test.rule_sanma(), omh_test.four() - 3, omh_test.match_1())$q$,
  'C-match_commit-12 replaced'
);

SELECT lives_ok(
  $q$SELECT omh_test.commits(format('DELETE FROM public.matches WHERE id = %L', omh_test.match_1()))$q$,
  'C-match_commit-13 match'
);
SELECT lives_ok(
  $q$SELECT omh_test.commits(format('SELECT public.delete_tournament(%L)', omh_test.tournament_1()))$q$,
  'C-match_commit-13 tournament'
);
RESET ROLE;

SELECT omh_test.set_auth(NULL);
SELECT omh_test.seed_standard();
SELECT omh_test.set_auth(omh_test.auth_c());
SET LOCAL ROLE authenticated;
SELECT public.leave_community(omh_test.community_1());
RESET ROLE;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $q$SELECT omh_test.commits(format('SELECT public.leave_community(%L)', omh_test.community_1()))$q$,
  'C-match_commit-13 last member'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::int FROM public.match_results WHERE match_id = omh_test.match_1()),
  0,
  'C-match_commit-13 last member results are gone'
);

SELECT * FROM finish();
ROLLBACK;
