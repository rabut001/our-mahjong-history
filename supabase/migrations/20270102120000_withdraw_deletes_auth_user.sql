-- 031: 退会は、離脱・墓石・auth.users の削除を 1 つのトランザクションで行う。
-- 消す相手は auth.uid() だけ。墓石になったのに auth.users が残っている人が呼ぶと、残りだけを消す。
-- トークンが使えなくなるので、アプリはこの関数を最後に呼ぶ。

CREATE OR REPLACE FUNCTION public.withdraw_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  joined_community uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログインが必要です'
      USING ERRCODE = '42501';
  END IF;

  -- 重なった参加・作成・退会の確定を待つ。先に退会が済んでいたら、行が見つからない
  SELECT p.id
  INTO actor
  FROM public.profiles p
  WHERE p.id = private.current_active_profile_id()
    AND p.withdrawn_at IS NULL
  FOR UPDATE;

  IF actor IS NOT NULL THEN
    -- 2 人が同時に退会しても互いを待ち合わないよう、決まった順に 1 つずつ離脱する
    FOR joined_community IN
      SELECT m.community_id
      FROM public.community_memberships m
      WHERE m.user_id = actor
      ORDER BY m.community_id
    LOOP
      DELETE FROM public.community_memberships m
      WHERE m.community_id = joined_community
        AND m.user_id = actor;
    END LOOP;

    PERFORM set_config('omh.withdrawing', 'on', true);

    UPDATE public.profiles
    SET
      display_name = '退会済みユーザ',
      comment = NULL,
      avatar_url = NULL,
      withdrawn_at = now(),
      auth_user_id = NULL
    WHERE id = actor;

    PERFORM set_config('omh.withdrawing', '', true);
  END IF;

  -- 利用中のプロフィールが指していれば、private.trg_protect_profile_tombstone が拒否する
  DELETE FROM auth.users u
  WHERE u.id = auth.uid();
END;
$$;
