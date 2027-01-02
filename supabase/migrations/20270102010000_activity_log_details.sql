-- 030: 操作ログに、元の表の名前と、メンバーの出入りの対象の人を残す。
-- 前からある行の新しい列は空のまま。

ALTER TABLE public.activity_logs
  ADD COLUMN table_name text,
  ADD COLUMN target_user_id uuid;

COMMENT ON COLUMN public.activity_logs.table_name IS
  '実際に変えた行の表の名前。列を足す前の行は NULL';
COMMENT ON COLUMN public.activity_logs.target_user_id IS
  '参加した人・外れた人の profiles.id。community_memberships の行だけ';

CREATE OR REPLACE FUNCTION private.trg_append_activity_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  log_entity_type text;
  log_entity_id uuid;
  log_target_user_id uuid;
  actor uuid;
  row_id uuid;
  row_participant_id uuid;
BEGIN
  -- まとめて消えるときは起点の操作だけを残す。麻雀グループが消えたことは、いつも残す
  IF pg_trigger_depth() > 1
     AND NOT (TG_TABLE_NAME = 'communities' AND TG_OP = 'DELETE') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT p.id
  INTO actor
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL;

  IF actor IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    row_id := OLD.id;
  ELSE
    row_id := NEW.id;
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'communities' THEN
      log_entity_type := 'community';
      log_entity_id := row_id;
    WHEN 'community_memberships' THEN
      log_entity_type := 'community';
      log_entity_id := COALESCE(NEW.community_id, OLD.community_id);
      log_target_user_id := COALESCE(NEW.user_id, OLD.user_id);
    WHEN 'community_rules' THEN
      log_entity_type := 'community';
      log_entity_id := COALESCE(NEW.community_id, OLD.community_id);
    WHEN 'community_invite_codes' THEN
      log_entity_type := 'community';
      log_entity_id := COALESCE(NEW.community_id, OLD.community_id);
    WHEN 'tournaments' THEN
      log_entity_type := 'tournament';
      log_entity_id := row_id;
    WHEN 'tournament_rules' THEN
      log_entity_type := 'tournament';
      log_entity_id := COALESCE(NEW.tournament_id, OLD.tournament_id);
    WHEN 'tournament_participants' THEN
      log_entity_type := 'tournament';
      log_entity_id := COALESCE(NEW.tournament_id, OLD.tournament_id);
    WHEN 'tournament_point_adjustments' THEN
      log_entity_type := 'tournament';
      row_participant_id := COALESCE(NEW.tournament_participant_id, OLD.tournament_participant_id);
      SELECT tp.tournament_id
      INTO log_entity_id
      FROM public.tournament_participants tp
      WHERE tp.id = row_participant_id;
    WHEN 'matches' THEN
      log_entity_type := 'match';
      log_entity_id := row_id;
    WHEN 'match_results' THEN
      log_entity_type := 'match';
      log_entity_id := COALESCE(NEW.match_id, OLD.match_id);
      IF TG_OP = 'DELETE' AND NOT EXISTS (
        SELECT 1 FROM public.matches m WHERE m.id = OLD.match_id
      ) THEN
        RETURN OLD;
      END IF;
    ELSE
      RAISE EXCEPTION 'activity log: unknown table %', TG_TABLE_NAME;
  END CASE;

  IF log_entity_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- 麻雀グループの行を消したときの CASCADE の分。CASCADE では pg_trigger_depth() が増えない
  IF TG_OP = 'DELETE'
     AND TG_TABLE_NAME IN ('community_memberships', 'community_invite_codes')
     AND NOT EXISTS (
       SELECT 1 FROM public.communities c WHERE c.id = log_entity_id
     ) THEN
    RETURN OLD;
  END IF;

  INSERT INTO public.activity_logs (
    entity_type, entity_id, table_name, target_user_id, action, actor_user_id
  )
  VALUES (
    log_entity_type,
    log_entity_id,
    TG_TABLE_NAME,
    log_target_user_id,
    CASE TG_OP
      WHEN 'INSERT' THEN 'insert'::public.activity_action
      WHEN 'UPDATE' THEN 'update'::public.activity_action
      WHEN 'DELETE' THEN 'delete'::public.activity_action
    END,
    actor
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- 所属を消してから墓石にする。墓石にした後は、操作した人が分からなくなる。
-- 本人の参加（join_community）と作成（create_community）も、先に同じ行をロックする。
-- 重なったら、先に確定した参加と作成の所属はここで消し、後からの参加と作成は断られる。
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
  -- 重なった参加・作成・退会の確定を待つ。先に退会が済んでいたら、行が見つからない
  SELECT p.id
  INTO actor
  FROM public.profiles p
  WHERE p.id = private.current_active_profile_id()
    AND p.withdrawn_at IS NULL
  FOR UPDATE;

  IF actor IS NULL OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'ログイン中の利用中プロフィールが必要です'
      USING ERRCODE = '42501';
  END IF;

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
END;
$$;

CREATE OR REPLACE FUNCTION public.create_community(name text, comment text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor uuid;
  new_id uuid;
BEGIN
  -- 重なった本人の退会の確定を待つ。退会した後なら、行が見つからない
  SELECT p.id
  INTO actor
  FROM public.profiles p
  WHERE p.auth_user_id = auth.uid()
    AND p.withdrawn_at IS NULL
  FOR KEY SHARE;

  IF actor IS NULL THEN
    RAISE EXCEPTION 'ログイン中の利用中プロフィールが必要です'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.communities (name, comment)
  VALUES (name, comment)
  RETURNING id INTO new_id;

  INSERT INTO public.community_memberships (community_id, user_id)
  VALUES (new_id, actor);

  RETURN new_id;
END;
$$;
