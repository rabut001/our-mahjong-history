-- 検証用のテストデータ（docs/test-cases.md の M-14）。
BEGIN;
SELECT no_plan();

CREATE FUNCTION pg_temp.row_counts()
RETURNS TABLE (table_name text, n bigint)
LANGUAGE sql
AS $$
  SELECT
    c.relname::text,
    (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %s', c.oid::regclass), false, true, '')))[1]::text::bigint
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace
    AND c.relkind IN ('r', 'p')
$$;

CREATE TEMP TABLE before_seed AS SELECT * FROM pg_temp.row_counts();

\ir staging-seed.inc

SELECT ok(a.n > b.n, 'M-14 ' || a.table_name)
FROM pg_temp.row_counts() a
JOIN before_seed b USING (table_name)
ORDER BY a.table_name;

SELECT lives_ok('SET CONSTRAINTS ALL IMMEDIATE', 'M-14 試合がそろっている');

SELECT * FROM finish();
ROLLBACK;
