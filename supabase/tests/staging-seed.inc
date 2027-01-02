-- 検証用の DB に入れるテスト用のデータ。scripts/staging-db.sh rebuild が使う。
-- public のすべての表に行を入れる（docs/test-cases.md の M-14）。表や列を足したら、ここも直す。
--
-- 既存のデータにありうる形を含める: 三麻と四麻、同点、マイナスの点数、レート 1 以外、ゲスト、
-- 麻雀グループを抜けた人、退会した人、試合に出ていない人、試合の無い大会、空の項目、期限切れの招待コード。
-- メールアドレスは実在しないもの（公開リポジトリ）。入れるときに、スクリプトが自分に届くアドレスに替える。
--
-- ID を固定するのは、作り直しても同じ URL で開けるようにするため。
DO $seed$
DECLARE
  auth_1 uuid := '57a60000-0000-4000-8000-0000000000a1';
  auth_2 uuid := '57a60000-0000-4000-8000-0000000000a2';
  auth_left uuid := '57a60000-0000-4000-8000-0000000000a3';
  auth_withdrawn uuid := '57a60000-0000-4000-8000-0000000000a4';
  auth_new uuid := '57a60000-0000-4000-8000-0000000000a5';
  profile_1 uuid;
  profile_2 uuid;
  profile_left uuid;
  profile_withdrawn uuid;
  group_main uuid := '57a60000-0000-4000-8000-0000000000c1';
  group_empty uuid := '57a60000-0000-4000-8000-0000000000c2';
  tournament_main uuid := '57a60000-0000-4000-8000-0000000000e1';
  tournament_empty uuid := '57a60000-0000-4000-8000-0000000000e2';
  rule_4 uuid := '57a60000-0000-4000-8000-0000000000f1';
  rule_3 uuid := '57a60000-0000-4000-8000-0000000000f2';
  part_1 uuid := '57a60000-0000-4000-8000-000000000101';
  part_2 uuid := '57a60000-0000-4000-8000-000000000102';
  part_left uuid := '57a60000-0000-4000-8000-000000000103';
  part_withdrawn uuid := '57a60000-0000-4000-8000-000000000104';
  part_guest_a uuid := '57a60000-0000-4000-8000-000000000105';
  part_guest_b uuid := '57a60000-0000-4000-8000-000000000106';
  part_guest_absent uuid := '57a60000-0000-4000-8000-000000000107';
  match_tie uuid := '57a60000-0000-4000-8000-000000000201';
  match_negative uuid := '57a60000-0000-4000-8000-000000000202';
  match_3 uuid := '57a60000-0000-4000-8000-000000000203';
BEGIN
  -- トークンの列は NULL だと Auth が読めないので空文字にする
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  SELECT
    u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.email,
    now(), now(), now(),
    '{"provider": "email", "providers": ["email"]}', jsonb_build_object('display_name', u.display_name),
    '', '', '', ''
  FROM (
    VALUES
      (auth_1, 'staging-1@example.com', '検証太郎'),
      (auth_2, 'staging-2@example.com', '検証花子'),
      (auth_left, 'staging-left@example.com', '抜けた次郎'),
      (auth_withdrawn, 'staging-withdrawn@example.com', '退会する三郎'),
      (auth_new, 'staging-new@example.com', '所属なし四郎')
  ) AS u (id, email, display_name);

  INSERT INTO auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  SELECT
    u.id, u.id::text, 'email',
    jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
    now(), now(), now()
  FROM auth.users u
  WHERE u.id IN (auth_1, auth_2, auth_left, auth_withdrawn, auth_new);

  -- profiles は登録の trigger が作る。表示名は、本人が決めた後の形にする。「所属なし四郎」だけは、まだ決めていない
  UPDATE public.profiles p
  SET display_name = u.raw_user_meta_data->>'display_name', display_name_decided_at = now()
  FROM auth.users u
  WHERE u.id = p.auth_user_id AND u.id IN (auth_1, auth_2, auth_left, auth_withdrawn);
  SELECT id INTO STRICT profile_1 FROM public.profiles WHERE auth_user_id = auth_1;
  SELECT id INTO STRICT profile_2 FROM public.profiles WHERE auth_user_id = auth_2;
  SELECT id INTO STRICT profile_left FROM public.profiles WHERE auth_user_id = auth_left;
  SELECT id INTO STRICT profile_withdrawn FROM public.profiles WHERE auth_user_id = auth_withdrawn;
  UPDATE public.profiles SET comment = '検証用のアカウント。' WHERE id = profile_1;

  -- 検証太郎の操作にする。操作ログはログインしている人の操作だけ残る
  PERFORM set_config('request.jwt.claims', json_build_object('sub', auth_1, 'role', 'authenticated')::text, true);

  INSERT INTO public.communities (id, name, comment) VALUES
    (group_main, '検証グループ', 'テスト用のデータが入ったグループ。'),
    (group_empty, '空のグループ', NULL);

  INSERT INTO public.community_memberships (community_id, user_id) VALUES
    (group_main, profile_1),
    (group_main, profile_2),
    (group_main, profile_left),
    (group_main, profile_withdrawn),
    (group_empty, profile_1);

  INSERT INTO public.community_invite_codes (community_id, code, expires_at, created_by) VALUES
    (group_main, 'STAG1NG234', '2099-12-31 00:00:00+09', profile_1),
    (group_empty, 'EXP1RED234', '2026-01-01 00:00:00+09', profile_1);

  INSERT INTO public.community_rules (
    community_id, name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled, other_points_1_name, rate, notes
  ) VALUES
    (group_main, '四麻標準', 4, 25000, 30000, 'kamicha', true, 'kamicha', 20, 10, true, false, NULL, 1, NULL),
    (group_main, '三麻', 3, 35000, 40000, 'split', false, NULL, NULL, NULL, false, true, '北', 0.5, 'ウマなし。');

  INSERT INTO public.tournaments (
    id, community_id, held_on, name, adjustment_points_1_title, adjustment_points_2_title, memo
  ) VALUES
    (tournament_main, group_main, '2026-08-01', '夏の大会', 'チップ', '会場の優遇', '三麻と四麻。'),
    (tournament_empty, group_main, '2027-01-10', '準備中の大会', NULL, NULL, NULL);

  INSERT INTO public.tournament_rules (
    id, tournament_id, name, player_count, starting_score, return_score, oka_tie_handling,
    uma_enabled, uma_tie_handling, uma_points_1, uma_points_2,
    tobi_enabled, yakitori_enabled, other_points_1_name, rate, notes
  ) VALUES
    (rule_4, tournament_main, '四麻標準', 4, 25000, 30000, 'kamicha', true, 'kamicha', 20, 10, true, false, NULL, 1, NULL),
    (rule_3, tournament_main, '三麻', 3, 35000, 40000, 'split', false, NULL, NULL, NULL, false, true, '北', 0.5, 'ウマなし。'),
    (gen_random_uuid(), tournament_main, '使っていないルール', 4, 25000, 25000, 'manual', true, 'split', 10, 5, false, false, NULL, 2, NULL);

  INSERT INTO public.tournament_participants (id, tournament_id, user_id, guest_display_name) VALUES
    (part_1, tournament_main, profile_1, NULL),
    (part_2, tournament_main, profile_2, NULL),
    (part_left, tournament_main, profile_left, NULL),
    (part_withdrawn, tournament_main, profile_withdrawn, NULL),
    (part_guest_a, tournament_main, NULL, 'ゲスト甲'),
    (part_guest_b, tournament_main, NULL, 'ゲスト乙'),
    (part_guest_absent, tournament_main, NULL, '出ていないゲスト');

  INSERT INTO public.tournament_point_adjustments (
    tournament_participant_id,
    adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5
  ) VALUES
    (part_1, 2, -1.5, 0, 0, 0),
    (part_guest_absent, 3, 0, 0, 0, 0);

  INSERT INTO public.matches (id, tournament_id, tournament_rule_id, manual_points_1_title, comment, created_at) VALUES
    (match_tie, tournament_main, rule_4, NULL, NULL, '2026-08-01 10:00:00+09'),
    (match_negative, tournament_main, rule_4, 'ご祝儀', 'トビあり。', '2026-08-01 11:00:00+09'),
    (match_3, tournament_main, rule_3, NULL, NULL, '2026-08-01 12:00:00+09');

  INSERT INTO public.match_results (
    match_id, tournament_participant_id, seat, score, base_points, uma_points, tobi_points,
    yakitori_points, other_points_1, other_points_2, other_points_3, other_points_4, other_points_5,
    manual_points_1, manual_points_2, manual_points_3, points, rank
  ) VALUES
    (match_tie, part_1, 'east', 35000, 25, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 45, 1),
    (match_tie, part_2, 'south', 25000, -5, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 2),
    (match_tie, part_left, 'west', 25000, -5, -10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -15, 2),
    (match_tie, part_guest_a, 'north', 15000, -15, -20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -35, 4),
    (match_negative, part_withdrawn, 'east', 60000, 50, 20, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 80, 1),
    (match_negative, part_1, 'south', 35000, 5, 10, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 18, 2),
    (match_negative, part_2, 'west', 10000, -20, -10, 0, 0, 0, 0, 0, 0, 0, -3, 0, 0, -33, 3),
    (match_negative, part_guest_b, 'north', -5000, -35, -20, -10, 0, 0, 0, 0, 0, 0, 0, 0, 0, -65, 4),
    (match_3, part_1, 'east', 50000, 25, 0, 0, 5, -1, 0, 0, 0, 0, 0, 0, 0, 14.5, 1),
    (match_3, part_guest_a, 'south', 40000, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0.5, 2),
    (match_3, part_2, 'west', 15000, -25, 0, 0, -5, 0, 0, 0, 0, 0, 0, 0, 0, -15, 3);

  -- 大会に出た後で、グループを抜けた人と退会した人。アプリと同じ関数を使う
  PERFORM set_config('request.jwt.claims', json_build_object('sub', auth_left, 'role', 'authenticated')::text, true);
  PERFORM public.leave_community(group_main);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', auth_withdrawn, 'role', 'authenticated')::text, true);
  PERFORM public.withdraw_account();
  PERFORM set_config('request.jwt.claims', '', true);
END
$seed$;
