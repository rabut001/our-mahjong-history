-- 件数の上限（docs/test-cases.md の C-count-*）。
BEGIN;
SELECT no_plan();
\ir helpers.inc

SELECT omh_test.seed_standard();

-- 親ごとの、行を n 件足す文。%s に件数が入る
CREATE TEMP TABLE counts (table_name text, parent_filter text, max_rows integer, message text, statement text)
  ON COMMIT DROP;
INSERT INTO counts VALUES
  (
    'community_rules', format('community_id = %L', omh_test.community_1()), 50,
    'ルールは、1つの麻雀グループに50件までです。',
    format(
      $q$INSERT INTO public.community_rules (
           community_id, name, player_count, starting_score, return_score, oka_tie_handling,
           uma_enabled, tobi_enabled, yakitori_enabled, rate
         )
         SELECT %L, gen_random_uuid(), 4, 25000, 30000, 'kamicha', false, false, false, 1
         FROM generate_series(1, %%s)$q$,
      omh_test.community_1()
    )
  ),
  (
    'tournaments', format('community_id = %L', omh_test.community_1()), 1000,
    '大会は、1つの麻雀グループに1,000件までです。',
    format(
      $q$INSERT INTO public.tournaments (community_id, held_on, name)
         SELECT %L, DATE '2026-08-01', '大会' FROM generate_series(1, %%s)$q$,
      omh_test.community_1()
    )
  ),
  (
    'tournament_rules', format('tournament_id = %L', omh_test.tournament_1()), 50,
    'ルールは、1つの大会に50件までです。',
    format(
      $q$INSERT INTO public.tournament_rules (
           tournament_id, name, player_count, starting_score, return_score, oka_tie_handling,
           uma_enabled, tobi_enabled, yakitori_enabled, rate
         )
         SELECT %L, gen_random_uuid(), 4, 25000, 30000, 'kamicha', false, false, false, 1
         FROM generate_series(1, %%s)$q$,
      omh_test.tournament_1()
    )
  ),
  (
    'tournament_participants', format('tournament_id = %L', omh_test.tournament_1()), 200,
    '参加者は、ゲストと合わせて200人までです。',
    format(
      $q$INSERT INTO public.tournament_participants (tournament_id, guest_display_name)
         SELECT %L, gen_random_uuid() FROM generate_series(1, %%s)$q$,
      omh_test.tournament_1()
    )
  ),
  (
    'matches', format('tournament_id = %L', omh_test.tournament_1()), 500,
    '試合は、1つの大会に500件までです。',
    format(
      $q$INSERT INTO public.matches (tournament_id, tournament_rule_id)
         SELECT %L, %L FROM generate_series(1, %%s)$q$,
      omh_test.tournament_1(), omh_test.t_rule_used()
    )
  );

CREATE FUNCTION omh_test.room(table_name text, parent_filter text, max_rows integer)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  n integer;
BEGIN
  EXECUTE format('SELECT count(*) FROM public.%I WHERE %s', table_name, parent_filter) INTO n;
  RETURN max_rows - n;
END;
$$;

GRANT SELECT ON counts TO authenticated;
SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  format(statement, omh_test.room(table_name, parent_filter, max_rows) + 1),
  'OM001', message, 'C-count-01 ' || table_name || ' 1 つの文で超える'
)
FROM counts;
SELECT lives_ok(
  format(statement, omh_test.room(table_name, parent_filter, max_rows)),
  'C-count-02 ' || table_name || ' 上限ちょうど'
)
FROM counts;
SELECT throws_ok(format(statement, 1), 'OM001', message, 'C-count-01 ' || table_name || ' 1 件ずつで超える')
FROM counts;
SELECT lives_ok(
  format('UPDATE public.tournaments SET memo = ''x'' WHERE id = %L', omh_test.tournament_1()),
  'C-count-03 上限でも編集できる'
);
DELETE FROM public.tournament_participants
WHERE id = (
  SELECT id FROM public.tournament_participants
  WHERE tournament_id = omh_test.tournament_1() AND guest_display_name <> 'ゲスト太郎'
  LIMIT 1
);
SELECT lives_ok(format(statement, 1), 'C-count-03 減らせば足せる')
FROM counts
WHERE table_name = 'tournament_participants';
SELECT lives_ok(
  format('SELECT public.delete_tournament(%L)', omh_test.tournament_1()),
  'C-count-03 上限でも大会を消せる'
);
RESET ROLE;

-- 1 人の所属。A はグループ 1 のほかに 98 のグループに所属する
CREATE TEMP TABLE many_communities ON COMMIT DROP AS
SELECT gen_random_uuid() AS id FROM generate_series(1, 98);
INSERT INTO public.communities (id, name) SELECT id, '多い' FROM many_communities;
INSERT INTO public.community_memberships (community_id, user_id)
SELECT m.id, p.id
FROM many_communities m, (VALUES (omh_test.profile_a()), (omh_test.profile_c())) AS p (id);
INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by)
VALUES (omh_test.community_2(), '2222222222', now() + interval '1 day', omh_test.profile_b());

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT lives_ok($q$SELECT public.create_community('100 番目')$q$, 'C-count-04 100 番目の作成');
SELECT throws_ok(
  $q$SELECT public.create_community('101 番目')$q$,
  'OM001', '所属できる麻雀グループは100までです。', 'C-count-04 101 番目の作成'
);
SELECT throws_ok(
  $q$SELECT public.join_community('2222222222')$q$,
  'OM001', '所属できる麻雀グループは100までです。', 'C-count-04 101 番目の参加'
);
SELECT lives_ok(
  $q$SELECT public.join_community('ABCDEFGHJK')$q$,
  'C-count-04 所属しているグループのコード'
);
SELECT public.leave_community(omh_test.community_1());
SELECT lives_ok($q$SELECT public.join_community('2222222222')$q$, 'C-count-04 抜ければ参加できる');
SELECT lives_ok($q$SELECT public.withdraw_account()$q$, 'C-count-04 上限でも退会できる');
RESET ROLE;

-- グループ 2 のメンバーを、B と合わせて 200 人にする
CREATE TEMP TABLE many_profiles ON COMMIT DROP AS
SELECT gen_random_uuid() AS auth_id FROM generate_series(1, 199);
INSERT INTO auth.users (id, aud, role, email)
SELECT auth_id, 'authenticated', 'authenticated', auth_id || '@example.com' FROM many_profiles;
SELECT lives_ok(
  format(
    $q$INSERT INTO public.community_memberships (community_id, user_id)
       SELECT %L, p.id FROM public.profiles p JOIN many_profiles m ON m.auth_id = p.auth_user_id$q$,
    omh_test.community_2()
  ),
  'C-count-05 200 人'
);
SELECT omh_test.set_auth(omh_test.auth_l());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$SELECT public.join_community('2222222222')$q$,
  'OM001', '麻雀グループのメンバーは200人までです。', 'C-count-05 201 人目の参加'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
