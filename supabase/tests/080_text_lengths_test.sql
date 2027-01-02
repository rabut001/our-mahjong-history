-- 文字の長さと小数の桁数（docs/test-cases.md の M-15、C-text-*、C-scale-*）。1 列だけを変えて、その列の検査を見る。
BEGIN;
SELECT no_plan();
\ir helpers.inc

SELECT omh_test.seed_standard();

-- 文字の列のすべて。kind は er.md の「文字の長さ」の種類
CREATE TEMP TABLE text_columns (table_name text, column_name text, kind text) ON COMMIT DROP;
INSERT INTO text_columns VALUES
  ('profiles', 'display_name', 'name'),
  ('communities', 'name', 'name'),
  ('community_rules', 'name', 'name'),
  ('tournaments', 'name', 'name'),
  ('tournament_rules', 'name', 'name'),
  ('tournament_participants', 'guest_display_name', 'name'),
  ('profiles', 'comment', 'text'),
  ('communities', 'comment', 'text'),
  ('community_rules', 'notes', 'text'),
  ('tournaments', 'memo', 'text'),
  ('tournament_rules', 'notes', 'text'),
  ('matches', 'comment', 'text'),
  ('profiles', 'avatar_url', 'url'),
  -- 形の CHECK があるか、DB の中だけで書く列
  ('community_invite_codes', 'code', 'other'),
  ('activity_logs', 'entity_type', 'other'),
  ('activity_logs', 'table_name', 'other');
INSERT INTO text_columns
SELECT t, 'other_points_' || i || '_name', 'title'
FROM unnest(ARRAY['community_rules', 'tournament_rules']) AS t, generate_series(1, 5) AS i
UNION ALL
SELECT 'tournaments', 'adjustment_points_' || i || '_title', 'title' FROM generate_series(1, 5) AS i
UNION ALL
SELECT 'matches', 'manual_points_' || i || '_title', 'title' FROM generate_series(1, 3) AS i;

SELECT set_eq(
  'SELECT table_name, column_name FROM text_columns',
  $q$SELECT table_name::text, column_name::text FROM information_schema.columns
     WHERE table_schema = 'public' AND data_type = 'text'$q$,
  'M-15 文字の列がすべて一覧にある'
);

-- 標準フィクスチャの行のうち、変えてよい 1 行の条件
CREATE TEMP TABLE targets (table_name text, row_filter text) ON COMMIT DROP;
INSERT INTO targets VALUES
  ('profiles', format('id = %L', omh_test.profile_a())),
  ('communities', format('id = %L', omh_test.community_1())),
  ('community_rules', format('id = %L', omh_test.rule_1())),
  ('tournaments', format('id = %L', omh_test.tournament_1())),
  ('tournament_rules', format('id = %L', omh_test.t_rule_free())),
  ('tournament_participants', format('id = %L', omh_test.part_guest())),
  ('tournament_point_adjustments', format('tournament_participant_id = %L', omh_test.part_a())),
  ('matches', format('id = %L', omh_test.match_1())),
  ('match_results', format('match_id = %L AND seat = ''east''', omh_test.match_1()));

CREATE TEMP TABLE cases (kind text, id text, label text, value text, ok boolean) ON COMMIT DROP;
INSERT INTO cases VALUES
  ('name', 'C-text-01', '空文字', '', false),
  ('name', 'C-text-01', '半角の空白だけ', '  ', false),
  ('name', 'C-text-01', '全角の空白だけ', E'\u3000', false),
  ('name', 'C-text-01', '改行とタブだけ', E'\n\r\n\t', false),
  ('name', 'C-text-01', 'ゼロ幅の文字だけ', E'\u200B\u200D\uFEFF', false),
  ('name', 'C-text-01', '空白に見える文字だけ', E'\u3164\u2800\uFE0F', false),
  ('name', 'C-text-02', '51 文字', repeat('あ', 51), false),
  ('name', 'C-text-02', '絵文字を含む 51 文字', repeat('😀', 50) || 'a', false),
  ('name', 'C-text-03', '50 文字', repeat('あ', 50), true),
  ('name', 'C-text-03', '絵文字 50 文字', repeat('😀', 50), true),
  ('name', 'C-text-03', '結合した絵文字', E'👨\u200D👩\u200D👧', true),
  ('name', 'C-text-03', '途中の空白', E'金曜\u3000麻雀 会', true),
  ('title', 'C-text-04', '51 文字', repeat('あ', 51), false),
  ('title', 'C-text-04', '50 文字', repeat('😀', 50), true),
  ('title', 'C-text-04', '空文字', '', true),
  ('title', 'C-text-04', 'NULL', NULL, true),
  ('text', 'C-text-05', '1,001 文字', repeat('あ', 1001), false),
  ('text', 'C-text-05', '改行を含む 1,000 文字', repeat(E'😀\n', 500), true),
  ('text', 'C-text-05', 'NULL', NULL, true);

GRANT SELECT ON text_columns, targets, cases TO authenticated;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;

SELECT CASE
  WHEN x.ok THEN lives_ok(x.statement, x.name)
  ELSE throws_ok(x.statement, '23514', NULL, x.name)
END
FROM (
  SELECT c.ok,
    format('UPDATE public.%I SET %I = %L WHERE %s', t.table_name, t.column_name, c.value, r.row_filter) AS statement,
    format('%s %s.%s %s', c.id, t.table_name, t.column_name, c.label) AS name
  FROM text_columns t
  JOIN cases c USING (kind)
  JOIN targets r USING (table_name)
  ORDER BY c.id, t.table_name, t.column_name, c.label
) x;

SELECT throws_ok(
  format(
    'UPDATE public.tournament_participants SET guest_display_name = %L WHERE id = %L',
    v.value, omh_test.part_guest()
  ),
  '23514', NULL, 'C-text-06 ' || v.label
)
FROM (VALUES
  ('前に半角の空白', ' 山田'), ('後に全角の空白', E'山田\u3000'), ('後に改行', E'山田\n')
) AS v (label, value);

-- 小数の桁数。51 桁はだめ、50 桁まではよい
CREATE TEMP TABLE scales ON COMMIT DROP AS
SELECT c.table_name::text, c.column_name::text
FROM information_schema.columns c
WHERE c.table_schema = 'public' AND c.data_type = 'numeric';
SELECT throws_ok(
  format('UPDATE public.%I SET %I = %L WHERE %s', table_name, column_name, '0.' || repeat('0', 50) || '1', row_filter),
  '23514', NULL, format('C-scale-01 %s.%s', table_name, column_name)
)
FROM scales JOIN targets USING (table_name)
ORDER BY table_name, column_name;
SELECT lives_ok(
  format('UPDATE public.%I SET %I = %L WHERE %s', table_name, column_name, '0.' || repeat('0', 49) || '1', row_filter),
  format('C-scale-02 %s.%s', table_name, column_name)
)
FROM scales JOIN targets USING (table_name)
ORDER BY table_name, column_name;
SELECT is(count(*), 20::bigint, 'C-scale-01 小数の列の数') FROM scales JOIN targets USING (table_name);
RESET ROLE;

SELECT throws_ok(
  format(
    'UPDATE public.profiles SET avatar_url = %L WHERE id = %L',
    'https://' || repeat('a', 2041), omh_test.profile_a()
  ),
  '23514', NULL, 'C-text-07 2,049 文字'
);
SELECT lives_ok(
  format(
    'UPDATE public.profiles SET avatar_url = %L WHERE id = %L',
    'https://' || repeat('a', 2040), omh_test.profile_a()
  ),
  'C-text-07 2,048 文字'
);

SELECT * FROM finish();
ROLLBACK;
