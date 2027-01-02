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
