-- 値の範囲（docs/test-cases.md の C-*）。1 列だけを変えて、その列の検査を見る。
BEGIN;
SELECT no_plan();
\ir helpers.inc

SELECT omh_test.seed_standard();

-- 標準フィクスチャの行のうち、変えてよい 1 行の条件
CREATE TEMP TABLE targets (table_name text, row_filter text) ON COMMIT DROP;
INSERT INTO targets VALUES
  ('community_rules', format('id = %L', omh_test.rule_1())),
  ('tournament_rules', format('id = %L', omh_test.t_rule_free())),
  ('tournaments', format('id = %L', omh_test.tournament_1())),
  ('tournament_point_adjustments', format('tournament_participant_id = %L', omh_test.part_a())),
  ('match_results', format('match_id = %L AND seat = ''east''', omh_test.match_1()));

CREATE TEMP TABLE ranges (table_name text, column_name text, low text, high text, below text, above text)
  ON COMMIT DROP;
INSERT INTO ranges
SELECT t, c, '0', '1000000', '-1', '1000001'
FROM unnest(ARRAY['community_rules', 'tournament_rules']) AS t,
  unnest(ARRAY['starting_score', 'return_score']) AS c
UNION ALL
SELECT t, c, '-100000', '100000', '-100001', '100001'
FROM unnest(ARRAY['community_rules', 'tournament_rules']) AS t,
  unnest(ARRAY['uma_points_1', 'uma_points_2']) AS c
UNION ALL
SELECT t, 'rate', '0', '1000', '-0.1', '1000.1'
FROM unnest(ARRAY['community_rules', 'tournament_rules']) AS t
UNION ALL
SELECT 'tournaments', 'held_on', '1900-01-01', '2100-12-31', '1899-12-31', '2101-01-01'
UNION ALL
SELECT 'tournament_point_adjustments', 'adjustment_points_' || i, '-100000', '100000', '-100000.1', '100000.1'
FROM generate_series(1, 5) AS i
UNION ALL
SELECT 'match_results', 'score', '-1000000', '1000000', '-1000001', '1000001'
UNION ALL
SELECT 'match_results', 'points', '-1200000000', '1200000000', '-1200000000.1', '1200000000.1'
UNION ALL
SELECT 'match_results', c, '-100000', '100000', '-100000.1', '100000.1'
FROM unnest(ARRAY[
  'base_points', 'uma_points', 'tobi_points', 'yakitori_points',
  'other_points_1', 'other_points_2', 'other_points_3', 'other_points_4', 'other_points_5',
  'manual_points_1', 'manual_points_2', 'manual_points_3'
]) AS c;

CREATE TEMP TABLE case_ids (table_name text, outside text, inside text) ON COMMIT DROP;
INSERT INTO case_ids VALUES
  ('community_rules', 'C-community_rules-13', 'C-community_rules-14'),
  ('tournament_rules', 'C-tournament_rules-13', 'C-tournament_rules-14'),
  ('tournaments', 'C-tournaments-04', 'C-tournaments-05'),
  ('tournament_point_adjustments', 'C-adjustments-03', 'C-adjustments-04'),
  ('match_results', 'C-match_results-07', 'C-match_results-07');

GRANT SELECT ON targets, ranges, case_ids TO authenticated;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;

SELECT throws_ok(
  format('UPDATE public.%I SET %I = %L WHERE %s', r.table_name, r.column_name, v.value, t.row_filter),
  '23514',
  NULL,
  format('%s %s = %s', i.outside, r.column_name, v.value)
)
FROM ranges r
JOIN targets t USING (table_name)
JOIN case_ids i USING (table_name)
JOIN information_schema.columns c
  ON c.table_schema = 'public' AND c.table_name = r.table_name AND c.column_name = r.column_name
CROSS JOIN LATERAL (
  SELECT unnest(ARRAY[r.below, r.above] || CASE c.data_type
    WHEN 'numeric' THEN ARRAY['NaN', 'Infinity', '-Infinity']
    WHEN 'date' THEN ARRAY['infinity', '-infinity']
    ELSE ARRAY[]::text[]
  END) AS value
) v
ORDER BY r.table_name, r.column_name;

SELECT lives_ok(
  format('UPDATE public.%I SET %I = %L WHERE %s', r.table_name, r.column_name, v.value, t.row_filter),
  format('%s %s = %s', i.inside, r.column_name, v.value)
)
FROM ranges r
JOIN targets t USING (table_name)
JOIN case_ids i USING (table_name)
CROSS JOIN LATERAL (
  SELECT unnest(ARRAY[r.low, r.high] || CASE
    WHEN r.column_name = 'rate' THEN ARRAY['0.5']
    WHEN r.table_name = 'tournament_point_adjustments' THEN ARRAY['-12.3']
    ELSE ARRAY[]::text[]
  END) AS value
) v
ORDER BY r.table_name, r.column_name;
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
