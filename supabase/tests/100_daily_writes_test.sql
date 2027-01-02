-- 1 日に残せる記録の数（docs/test-cases.md の M-16、C-daily-*）。
BEGIN;
SELECT no_plan();
\ir helpers.inc

SELECT omh_test.seed_standard();

SELECT set_eq(
  $q$SELECT t.event_object_table, t.action_timing, t.event_manipulation, t.action_orientation
     FROM information_schema.triggers t
     WHERE t.trigger_schema = 'public' AND t.action_statement LIKE '%private.trg_limit_daily_writes()'$q$,
  $q$SELECT DISTINCT t.event_object_table, w.timing, e.event, 'STATEMENT'
     FROM information_schema.triggers t
     CROSS JOIN (VALUES ('BEFORE'), ('AFTER')) AS w (timing)
     CROSS JOIN (VALUES ('INSERT'), ('UPDATE')) AS e (event)
     WHERE t.trigger_schema = 'public' AND t.action_statement LIKE '%private.trg_append_activity_log()'$q$,
  'M-16 操作ログを残す表のすべてで、文の前と後に数える'
);

-- A だけの麻雀グループ。離脱に使う
INSERT INTO public.communities (id, name) VALUES ('c0000000-0000-4000-8000-0000000000da', 'A だけのグループ');
INSERT INTO public.community_memberships (community_id, user_id)
VALUES ('c0000000-0000-4000-8000-0000000000da', omh_test.profile_a());

CREATE FUNCTION omh_test.add_logs(actor uuid, n integer, at timestamptz)
RETURNS void
LANGUAGE sql
AS $$
  INSERT INTO public.activity_logs (entity_type, entity_id, action, actor_user_id, created_at)
  SELECT 'tournament', omh_test.tournament_1(), 'update', actor, at FROM generate_series(1, n)
$$;

-- どれも操作ログが 1 行増える
CREATE TEMP TABLE writes (label text, statement text) ON COMMIT DROP;
INSERT INTO writes VALUES
  ('大会の UPDATE', format('UPDATE public.tournaments SET memo = ''x'' WHERE id = %L', omh_test.tournament_1())),
  (
    'ゲストの INSERT',
    format(
      'INSERT INTO public.tournament_participants (tournament_id, guest_display_name) VALUES (%L, gen_random_uuid())',
      omh_test.tournament_1()
    )
  ),
  ('招待コードの発行', format('SELECT public.issue_invite_code(%L)', omh_test.community_1()));
GRANT SELECT ON writes TO authenticated;

SELECT omh_test.add_logs(omh_test.profile_a(), 20000, now() - interval '24 hours');
SELECT omh_test.add_logs(omh_test.profile_a(), 9999, now() - interval '23 hours');

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  format('UPDATE public.match_results SET score = score WHERE match_id = %L', omh_test.match_1()),
  'OM001', '1日に保存できる回数を超えました。時間をおいてやり直してください。',
  'C-daily-01 1 つの文で超える'
);
SELECT lives_ok(statement, 'C-daily-02 10,000 行目') FROM writes WHERE label = '大会の UPDATE';
SELECT throws_ok(
  statement, 'OM001', '1日に保存できる回数を超えました。時間をおいてやり直してください。', 'C-daily-01 ' || label
)
FROM writes;
SELECT throws_ok(
  format('UPDATE public.tournaments SET name = '''' WHERE id = %L', omh_test.tournament_1()),
  'OM001', NULL, 'C-daily-05 大会の UPDATE'
);
SELECT throws_ok(
  format('INSERT INTO public.tournaments (community_id, name, held_on) VALUES (%L, '''', ''2026-01-01'')', omh_test.community_1()),
  'OM001', NULL, 'C-daily-05 大会の INSERT'
);
SELECT lives_ok(
  format('UPDATE public.profiles SET comment = ''x'' WHERE id = %L', omh_test.profile_a()),
  'C-daily-03 プロフィールの編集'
);
SELECT lives_ok(
  format('DELETE FROM public.community_memberships WHERE user_id = %L', omh_test.profile_c()),
  'C-daily-03 除名'
);
SELECT lives_ok(format('DELETE FROM public.matches WHERE id = %L', omh_test.match_1()), 'C-daily-03 試合の削除');
SELECT lives_ok(format('SELECT public.delete_tournament(%L)', omh_test.tournament_1()), 'C-daily-03 大会の削除');
SELECT lives_ok(
  'SELECT public.leave_community(''c0000000-0000-4000-8000-0000000000da'')',
  'C-daily-03 離脱'
);
SELECT lives_ok('SELECT public.withdraw_account()', 'C-daily-03 退会');
RESET ROLE;

SELECT omh_test.set_auth(omh_test.auth_b());
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  format('UPDATE public.communities SET comment = ''x'' WHERE id = %L', omh_test.community_2()),
  'C-daily-04 ほかの人'
);
RESET ROLE;

SELECT omh_test.set_auth(NULL);
SELECT omh_test.add_logs(omh_test.profile_b(), 10000, now());
SELECT lives_ok(
  format('UPDATE public.communities SET comment = ''y'' WHERE id = %L', omh_test.community_2()),
  'C-daily-04 操作した人が分からない（SQL Editor など）'
);

SELECT * FROM finish();
ROLLBACK;
