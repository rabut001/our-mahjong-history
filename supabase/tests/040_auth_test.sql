BEGIN;
\ir helpers.inc
SELECT no_plan();
SELECT omh_test.seed_standard();

SELECT omh_test.insert_auth_user(
  'a0000000-0000-4000-8000-0000000000f1',
  'signup01@example.com',
  true
);
SELECT is(
  (
    SELECT count(*)::int
    FROM public.profiles
    WHERE auth_user_id = 'a0000000-0000-4000-8000-0000000000f1'
      AND withdrawn_at IS NULL
  ),
  1,
  'F-signup-01 count'
);
SELECT is(
  (
    SELECT display_name
    FROM public.profiles
    WHERE auth_user_id = 'a0000000-0000-4000-8000-0000000000f1'
  ),
  'signup01',
  'F-signup-01 display_name from email'
);
SELECT is(
  (
    SELECT avatar_url
    FROM public.profiles
    WHERE auth_user_id = 'a0000000-0000-4000-8000-0000000000f1'
  ),
  NULL,
  'F-signup-01 email avatar empty'
);

CREATE FUNCTION omh_test.signup_avatar(id uuid, metadata jsonb)
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  VALUES (
    signup_avatar.id, 'authenticated', 'authenticated', signup_avatar.id || '@example.com',
    '{"provider":"google"}', metadata
  );
  RETURN (
    SELECT coalesce(p.avatar_url, '空') FROM public.profiles p WHERE p.auth_user_id = signup_avatar.id
  );
END;
$$;
SELECT is(
  omh_test.signup_avatar(
    'a0000000-0000-4000-8000-0000000000f3', '{"avatar_url":"https://example.com/a.png"}'
  ),
  'https://example.com/a.png',
  'F-signup-03 avatar_url'
);
SELECT is(
  omh_test.signup_avatar(
    'a0000000-0000-4000-8000-0000000000f4', '{"picture":"https://example.com/b.png"}'
  ),
  'https://example.com/b.png',
  'F-signup-03 picture'
);
SELECT is(
  omh_test.signup_avatar(
    'a0000000-0000-4000-8000-0000000000f5', '{"avatar_url":"http://example.com/a.png"}'
  ),
  '空',
  'F-signup-04'
);

SELECT is(
  omh_test.signup_avatar(
    'a0000000-0000-4000-8000-0000000000f6',
    jsonb_build_object('avatar_url', 'https://' || repeat('a', 2041))
  ),
  '空',
  'F-signup-09'
);

-- 登録して、付いた表示名を返す。email は空でもよい（LINE は返さないことがある）
CREATE FUNCTION omh_test.signup_name(metadata jsonb, email text DEFAULT 'mail-name@example.com')
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid := gen_random_uuid();
  result text;
BEGIN
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  VALUES (new_id, 'authenticated', 'authenticated', signup_name.email, '{"provider":"google"}', metadata);
  SELECT p.display_name INTO result FROM public.profiles p WHERE p.auth_user_id = new_id;
  DELETE FROM public.profiles WHERE auth_user_id = new_id;
  DELETE FROM auth.users WHERE id = new_id;
  RETURN result;
END;
$$;
SELECT is(omh_test.signup_name(v.metadata, v.email), v.expected, v.name)
FROM (VALUES
  (jsonb_build_object('full_name', repeat('あ', 51)), NULL, repeat('あ', 50), 'F-signup-05 51 文字'),
  (jsonb_build_object('full_name', repeat('😀', 100000)), NULL, repeat('😀', 50), 'F-signup-05 とても長い絵文字'),
  (jsonb_build_object('name', repeat('a', 49) || '  b'), NULL, repeat('a', 49), 'F-signup-05 50 文字目が空白'),
  ('{}', repeat('a', 60) || '@example.com', repeat('a', 50), 'F-signup-05 メールの @ より前'),
  ('{"full_name":" 山田\u3000"}', NULL, '山田', 'F-signup-06 前後の空白'),
  ('{"display_name":"","full_name":"\u200b","name":"\u3000"}', 'mail-name@example.com', 'mail-name', 'F-signup-07 使えない名前は飛ばす'),
  ('{"full_name":"退会済みユーザ"}', 'mail-name@example.com', 'mail-name', 'F-signup-07 退会した人の表示名'),
  ('{}', NULL, '名前未設定', 'F-signup-08 候補が無い'),
  (NULL, NULL, '名前未設定', 'F-signup-08 metadata が無い'),
  (jsonb_build_object('name', '退会済みユーザ' || repeat(' ', 50) || 'a'), NULL, '名前未設定', 'F-signup-08 短くすると退会した人の表示名')
) AS v (metadata, email, expected, name);

SELECT omh_test.set_auth(omh_test.auth_a());
SET LOCAL ROLE authenticated;
SELECT throws_ok(
  $q$INSERT INTO public.profiles (auth_user_id, display_name)
     VALUES ('a0000000-0000-4000-8000-000000000077', 'X')$q$,
  '42501',
  NULL,
  'F-signup-02'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
