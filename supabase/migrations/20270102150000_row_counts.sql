-- 032: 件数の上限。正は docs/er.md の「件数の上限」。

-- 文で足した行の親ごとに、件数が上限を超えていないかを見る。
-- 引数: 親の表、親を指す列、上限、超えたときの文（%s に上限が入る）。文は画面にそのまま出す
CREATE FUNCTION private.trg_limit_row_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_table constant text := TG_ARGV[0];
  parent_column constant text := TG_ARGV[1];
  max_rows constant integer := TG_ARGV[2];
  parent_id uuid;
  row_count bigint;
BEGIN
  FOR parent_id IN EXECUTE format('SELECT DISTINCT %1$I FROM new_rows ORDER BY %1$I', parent_column) LOOP
    -- 同じ親に同時に足すときは、先の確定を待ってから数える。
    -- FK の確認（FOR KEY SHARE）とは重なってよいので、ほかの操作と待ち合わない
    EXECUTE format('SELECT 1 FROM public.%I WHERE id = $1 FOR NO KEY UPDATE', parent_table)
    USING parent_id;

    EXECUTE format('SELECT count(*) FROM public.%I WHERE %I = $1', TG_TABLE_NAME, parent_column)
    INTO row_count
    USING parent_id;

    IF row_count > max_rows THEN
      RAISE EXCEPTION '%', format(TG_ARGV[3], to_char(max_rows, 'FM999,999'))
        USING ERRCODE = 'OM001';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_limit_row_count() FROM PUBLIC;

-- 所属は、プロフィール、麻雀グループの順にロックする（参加・退会と同じ）。trigger は名前の順に動く
CREATE TRIGGER trg_limit_count_1_per_profile
  AFTER INSERT ON public.community_memberships
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'profiles', 'user_id', '100', '所属できる麻雀グループは%sまでです。'
  );

CREATE TRIGGER trg_limit_count_2_per_community
  AFTER INSERT ON public.community_memberships
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'communities', 'community_id', '200', '麻雀グループのメンバーは%s人までです。'
  );

CREATE TRIGGER trg_limit_count
  AFTER INSERT ON public.community_rules
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'communities', 'community_id', '50', 'ルールは、1つの麻雀グループに%s件までです。'
  );

CREATE TRIGGER trg_limit_count
  AFTER INSERT ON public.tournaments
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'communities', 'community_id', '1000', '大会は、1つの麻雀グループに%s件までです。'
  );

CREATE TRIGGER trg_limit_count
  AFTER INSERT ON public.tournament_rules
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'tournaments', 'tournament_id', '50', 'ルールは、1つの大会に%s件までです。'
  );

CREATE TRIGGER trg_limit_count
  AFTER INSERT ON public.tournament_participants
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'tournaments', 'tournament_id', '200', '参加者は、ゲストと合わせて%s人までです。'
  );

CREATE TRIGGER trg_limit_count
  AFTER INSERT ON public.matches
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.trg_limit_row_count(
    'tournaments', 'tournament_id', '500', '試合は、1つの大会に%s件までです。'
  );
