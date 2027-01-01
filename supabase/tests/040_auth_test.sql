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
  '名前未設定',
  'F-signup-01 display_name'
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
SELECT is(
  (
    SELECT display_name_decided_at
    FROM public.profiles
    WHERE auth_user_id = 'a0000000-0000-4000-8000-0000000000f1'
  ),
  NULL,
  'F-signup-01 まだ決めていない'
);

-- 名前とアイコンが届いた登録をし、付いたプロフィールを「名前 アイコン 印」で返す。続けて、別の方法の情報を足す
CREATE FUNCTION omh_test.signup_profile(app_metadata jsonb, later_app_metadata jsonb DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  new_id uuid := gen_random_uuid();
  metadata constant jsonb := '{"display_name":"届いた名前","full_name":"届いた名前","name":"届いた名前","picture":"https://example.com/a.png"}';
BEGIN
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  VALUES (new_id, 'authenticated', 'authenticated', new_id || '@example.com', app_metadata, metadata);
  IF later_app_metadata IS NOT NULL THEN
    UPDATE auth.users SET raw_app_meta_data = later_app_metadata, raw_user_meta_data = metadata || '{"iss":"x"}'
    WHERE id = new_id;
  END IF;
  RETURN (
    SELECT concat_ws(' ', p.display_name, coalesce(p.avatar_url, '空'), coalesce(p.display_name_decided_at::text, '空'))
    FROM public.profiles p WHERE p.auth_user_id = new_id
  );
END;
$$;
SELECT is(omh_test.signup_profile(v.app_metadata), '名前未設定 空 空', 'F-signup-13 ' || v.label)
FROM (VALUES
  ('{"provider":"email","providers":["email"]}'::jsonb, 'メール'),
  ('{}', 'provider が無い'),
  (NULL, '情報が無い')
) AS v (app_metadata, label);
SELECT is(
  omh_test.signup_profile(jsonb_build_object('provider', provider)),
  '届いた名前 https://example.com/a.png ' || now(),
  'F-signup-14 ' || provider
)
FROM unnest(ARRAY['google', 'custom:line']) AS provider;
SELECT is(
  omh_test.signup_profile('{"provider":"email"}', '{"provider":"google","providers":["google"]}'),
  '名前未設定 空 空',
  'F-signup-15'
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
  (jsonb_build_object('full_name', repeat('😀', 1000)), NULL, repeat('😀', 50), 'F-signup-05 とても長い絵文字'),
  (jsonb_build_object('name', repeat('a', 49) || '  b'), NULL, repeat('a', 49), 'F-signup-05 50 文字目が空白'),
  ('{}', repeat('a', 60) || '@example.com', repeat('a', 50), 'F-signup-05 メールの @ より前'),
  ('{"full_name":" 山田\u3000"}', NULL, '山田', 'F-signup-06 前後の空白'),
  ('{"display_name":"","full_name":"\u200b","name":"\u3000"}', 'mail-name@example.com', 'mail-name', 'F-signup-07 使えない名前は飛ばす'),
  ('{"full_name":"退会済みユーザ"}', 'mail-name@example.com', 'mail-name', 'F-signup-07 退会した人の表示名'),
  ('{}', NULL, '名前未設定', 'F-signup-08 候補が無い'),
  (NULL, NULL, '名前未設定', 'F-signup-08 metadata が無い'),
  (jsonb_build_object('name', '退会済みユーザ' || repeat(' ', 50) || 'a'), NULL, '名前未設定', 'F-signup-08 短くすると退会した人の表示名')
) AS v (metadata, email, expected, name);

-- JSON の文字列にしたときに、ちょうど n バイトになる情報。'あ' は 3 バイト、{"x": ""} は 9 バイト
CREATE FUNCTION omh_test.metadata_of(n integer)
RETURNS jsonb
LANGUAGE sql
AS $$
  SELECT jsonb_build_object('x', repeat('あ', (n - 9) / 3) || repeat('a', (n - 9) % 3))
$$;
SELECT is(octet_length(omh_test.metadata_of(n)::text), n, 'F-signup-10 前提 ' || n)
FROM unnest(ARRAY[10000, 10001, 20000, 20001]) AS n;

CREATE TEMP TABLE big_user (id uuid) ON COMMIT DROP;
INSERT INTO big_user VALUES ('a0000000-0000-4000-8000-0000000000e1');
CREATE FUNCTION omh_test.insert_metadata(id uuid, metadata jsonb)
RETURNS void
LANGUAGE sql
AS $$
  INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
  VALUES (id, 'authenticated', 'authenticated', id || '@example.com', '{"provider":"email"}', metadata)
$$;
CREATE FUNCTION omh_test.update_metadata(metadata jsonb)
RETURNS void
LANGUAGE sql
AS $$
  UPDATE auth.users SET raw_user_meta_data = metadata WHERE id = (SELECT b.id FROM big_user b)
$$;
SELECT throws_ok(
  $q$SELECT omh_test.insert_metadata('a0000000-0000-4000-8000-0000000000e2', omh_test.metadata_of(10001))$q$,
  'PT413', NULL, 'F-signup-10 10,001 バイト'
);
SELECT is_empty(
  $q$SELECT 1 FROM public.profiles WHERE auth_user_id = 'a0000000-0000-4000-8000-0000000000e2'$q$,
  'F-signup-10 profiles は増えない'
);
SELECT lives_ok(
  'SELECT omh_test.insert_metadata(id, omh_test.metadata_of(10000)) FROM big_user',
  'F-signup-10 10,000 バイト'
);
SELECT lives_ok(
  $q$SELECT omh_test.update_metadata(omh_test.metadata_of(10000) || jsonb_build_object(
       'iss', 'https://accounts.google.com', 'sub', repeat('1', 21), 'email', 'big@example.com', 'email_verified', true,
       'name', repeat('名', 200), 'full_name', repeat('名', 200), 'provider_id', repeat('1', 21),
       'picture', 'https://' || repeat('a', 2000), 'avatar_url', 'https://' || repeat('a', 2000)
     ))$q$,
  'F-signup-11 届いた情報を足す'
);
SELECT lives_ok('SELECT omh_test.update_metadata(omh_test.metadata_of(20000))', 'F-signup-11 20,000 バイト');
SELECT throws_ok(
  'SELECT omh_test.update_metadata(omh_test.metadata_of(20001))', 'PT413', NULL, 'F-signup-11 20,001 バイト'
);

SET LOCAL session_replication_role = replica;
SELECT omh_test.update_metadata(omh_test.metadata_of(30000));
SET LOCAL session_replication_role = origin;
SELECT lives_ok(
  'UPDATE auth.users SET raw_user_meta_data = raw_user_meta_data, encrypted_password = ''x'', last_sign_in_at = now()
   WHERE id = (SELECT id FROM big_user)',
  'F-signup-12 同じ値のまま、ほかの列を変える'
);
SELECT lives_ok(
  $q$SELECT omh_test.update_metadata(jsonb_build_object('x', repeat('b', 29991)))$q$, 'F-signup-12 同じ大きさ'
);
SELECT throws_ok(
  'SELECT omh_test.update_metadata(omh_test.metadata_of(30001))', 'PT413', NULL, 'F-signup-12 大きくする'
);
SELECT lives_ok('SELECT omh_test.update_metadata(omh_test.metadata_of(25000))', 'F-signup-12 小さくする');
SELECT omh_test.set_auth((SELECT id FROM big_user));
SET LOCAL ROLE authenticated;
SELECT lives_ok('SELECT public.withdraw_account()', 'F-signup-12 退会');
RESET ROLE;
SELECT omh_test.set_auth(NULL);
SELECT is_empty('SELECT 1 FROM auth.users WHERE id = (SELECT id FROM big_user)', 'F-signup-12 退会で消える');

SELECT omh_test.insert_metadata(id, '{"a":1}') FROM big_user;
SELECT lives_ok('SELECT omh_test.update_metadata(NULL)', 'F-signup-12 空にする');

INSERT INTO auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data)
VALUES (
  'a0000000-0000-4000-8000-0000000000f7', 'authenticated', 'authenticated', 'authuser@example.com', 'x',
  '{"provider":"email"}'
);
SELECT is(
  (SELECT encrypted_password FROM auth.users WHERE id = 'a0000000-0000-4000-8000-0000000000f7'),
  NULL, 'F-authuser-01 INSERT'
);
UPDATE auth.users SET encrypted_password = 'y', last_sign_in_at = now()
WHERE id = 'a0000000-0000-4000-8000-0000000000f7';
SELECT results_eq(
  $q$SELECT encrypted_password::text, last_sign_in_at FROM auth.users
     WHERE id = 'a0000000-0000-4000-8000-0000000000f7'$q$,
  'VALUES (NULL::text, now())', 'F-authuser-01 UPDATE'
);

INSERT INTO auth.users (id, aud, role, email, raw_app_meta_data) VALUES (
  'a0000000-0000-4000-8000-0000000000f8', 'authenticated', 'authenticated', NULL, '{"provider":"custom:line"}'
);
SELECT throws_ok(
  format('UPDATE auth.users SET email = %L WHERE id = %L', v.email, v.id), 'PT403', NULL, 'F-authuser-02 ' || v.label
)
FROM (VALUES
  ('other@example.com', 'a0000000-0000-4000-8000-0000000000f7', '別のアドレス'),
  (NULL, 'a0000000-0000-4000-8000-0000000000f7', '空にする'),
  ('other@example.com', 'a0000000-0000-4000-8000-0000000000f8', '空からアドレス')
) AS v (email, id, label);
SELECT lives_ok(
  $q$UPDATE auth.users SET
       email = email, email_change = 'other@example.com', email_change_sent_at = now(), email_confirmed_at = now(),
       last_sign_in_at = now(), confirmation_token = id::text, recovery_token = id::text, email_change_token_new = id::text
     WHERE id IN ('a0000000-0000-4000-8000-0000000000f7', 'a0000000-0000-4000-8000-0000000000f8')$q$,
  'F-authuser-03 UPDATE'
);
DELETE FROM public.profiles
WHERE auth_user_id IN ('a0000000-0000-4000-8000-0000000000f7', 'a0000000-0000-4000-8000-0000000000f8');
SELECT lives_ok(
  $q$DELETE FROM auth.users
     WHERE id IN ('a0000000-0000-4000-8000-0000000000f7', 'a0000000-0000-4000-8000-0000000000f8')$q$,
  'F-authuser-03 DELETE'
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
