-- public / private の権限が、下の許可の一覧と完全に一致するかを調べる（docs/test-cases.md の M-13）。
-- 一覧が権限の正。表や関数を足す・消すとき、権限を変えるときは、migration と一緒にここも直す。
--
-- CI・手元・本番で同じものを使う（check-grants.sh）。読み取りだけ。
-- supabase db query は 1 つの文しか受け付けないので、1 つの SELECT で書く。
-- 結果は、一致すれば「OK」の 1 行。違えば「一覧に無い」「DB に無い」の行。
-- 表・シーケンス・関数は、権限を出さないものも「全ロール」「権限なし」と書く。
-- 書かないと、GRANT と一覧の両方を忘れたときに気づけない。
--
-- 種類ごとの書き方
--   schema    スキーマ
--   table     表・ビュー。列だけに付ける権限は、下の expected_columns に表ごとに書く
--   sequence  シーケンス
--   function  関数。SECURITY DEFINER は後ろに (DEFINER) を付ける
--   default   postgres がこれから作るものの既定の権限。1 行も書かない
--   member    ほかのロールの権限を引き継ぐ設定。1 行も書かない
-- PUBLIC と anon に書いてよいのは、public スキーマの USAGE と、次の例外だけ。
--   private.check_api_request と、それを呼ぶための private の USAGE。データ API が、
--   要求のロールに切り替わった後、本体の前に必ず呼ぶ。anon で呼べないと、未ログインの要求が別のエラーになる

with expected_list (kind, object, grantee, privileges) as (
  values
    ('schema', 'public', 'PUBLIC', 'USAGE'),
    ('schema', 'public', 'anon', 'USAGE'),
    ('schema', 'public', 'authenticated', 'USAGE'),
    ('schema', 'public', 'service_role', 'USAGE'),
    ('schema', 'private', 'anon', 'USAGE'),
    ('schema', 'private', 'authenticated', 'USAGE'),
    ('schema', 'private', 'service_role', 'USAGE'),

    ('table', 'public.communities', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.community_memberships', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.community_rules', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.community_invite_codes', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.tournaments', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.tournament_rules', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.tournament_participants', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.tournament_point_adjustments', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.matches', 'authenticated', 'SELECT, DELETE'),
    ('table', 'public.match_results', 'authenticated', 'SELECT, DELETE'),

    ('table', 'public.profiles', 'service_role', 'ALL'),
    ('table', 'public.communities', 'service_role', 'ALL'),
    ('table', 'public.community_memberships', 'service_role', 'ALL'),
    ('table', 'public.community_rules', 'service_role', 'ALL'),
    ('table', 'public.community_invite_codes', 'service_role', 'ALL'),
    ('table', 'public.tournaments', 'service_role', 'ALL'),
    ('table', 'public.tournament_rules', 'service_role', 'ALL'),
    ('table', 'public.tournament_participants', 'service_role', 'ALL'),
    ('table', 'public.tournament_point_adjustments', 'service_role', 'ALL'),
    ('table', 'public.matches', 'service_role', 'ALL'),
    ('table', 'public.match_results', 'service_role', 'ALL'),
    ('table', 'public.activity_logs', 'service_role', 'ALL'),

    ('function', 'public.create_community(text, text)', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.join_community(text)', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.issue_invite_code(uuid)', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.get_own_profile()', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.leave_community(uuid)', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.withdraw_account()', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'public.save_match(uuid, uuid, jsonb, uuid, text, text, text, text)', 'authenticated', 'EXECUTE'),
    ('function', 'public.save_point_adjustments(uuid, jsonb, text, text, text, text, text)', 'authenticated', 'EXECUTE'),
    ('function', 'public.delete_tournament(uuid)', 'authenticated', 'EXECUTE'),

    ('function', 'private.check_api_request()', 'anon', 'EXECUTE (DEFINER)'),
    ('function', 'private.check_api_request()', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'private.check_api_request()', 'service_role', 'EXECUTE (DEFINER)'),
    ('function', 'private.is_community_member(uuid)', 'authenticated', 'EXECUTE (DEFINER)'),
    ('function', 'private.is_community_member(uuid)', 'service_role', 'EXECUTE (DEFINER)'),
    ('function', 'private.current_active_profile_id()', 'service_role', 'EXECUTE (DEFINER)'),
    ('function', 'private.nullify_if_blank(text)', 'authenticated', 'EXECUTE'),
    ('function', 'private.nullify_if_blank(text)', 'service_role', 'EXECUTE'),
    ('function', 'private.tg_set_updated_at()', '全ロール', '権限なし'),
    ('function', 'private.trg_append_activity_log()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.trg_delete_community_if_last_member()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.trg_revoke_invite_code_on_removal()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.trg_protect_profile_tombstone()', '全ロール', '権限なし'),
    ('function', 'private.trg_uppercase_invite_code()', '全ロール', '権限なし'),
    ('function', 'private.trg_prevent_used_tournament_rule_update()', '全ロール', '権限なし'),
    ('function', 'private.trg_participant_must_be_current_member()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.trg_match_result_same_tournament()', '全ロール', '権限なし'),
    ('function', 'private.trg_check_match_on_commit()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.normalize_invite_code(text)', '全ロール', '権限なし'),
    ('function', 'private.handle_new_user()', '全ロール', '権限なし (DEFINER)'),
    ('function', 'private.delete_withdrawn_auth_users()', '全ロール', '権限なし')
),
-- 列だけに付ける権限。表、ロール、権限、列の並び。ここに無い列は読み書きできない
expected_columns (table_name, grantee, privilege, columns) as (
  values
    ('public.profiles', 'authenticated', 'SELECT', 'id, display_name, comment, avatar_url'),
    ('public.profiles', 'authenticated', 'UPDATE', 'display_name, comment'),
    ('public.communities', 'authenticated', 'UPDATE', 'name, comment'),
    ('public.community_rules', 'authenticated', 'INSERT', 'id, community_id, name, player_count, starting_score, return_score, oka_tie_handling, uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled, other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate, notes'),
    ('public.community_rules', 'authenticated', 'UPDATE', 'name, player_count, starting_score, return_score, oka_tie_handling, uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled, other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate, notes'),
    ('public.tournaments', 'authenticated', 'INSERT', 'id, community_id, held_on, name, memo, adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title, adjustment_points_4_title, adjustment_points_5_title'),
    ('public.tournaments', 'authenticated', 'UPDATE', 'held_on, name, memo, adjustment_points_1_title, adjustment_points_2_title, adjustment_points_3_title, adjustment_points_4_title, adjustment_points_5_title'),
    ('public.tournament_rules', 'authenticated', 'INSERT', 'id, tournament_id, name, player_count, starting_score, return_score, oka_tie_handling, uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled, other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate, notes'),
    ('public.tournament_rules', 'authenticated', 'UPDATE', 'name, player_count, starting_score, return_score, oka_tie_handling, uma_enabled, uma_tie_handling, uma_points_1, uma_points_2, tobi_enabled, yakitori_enabled, other_points_1_name, other_points_2_name, other_points_3_name, other_points_4_name, other_points_5_name, rate, notes'),
    ('public.tournament_participants', 'authenticated', 'INSERT', 'id, tournament_id, user_id, guest_display_name'),
    ('public.tournament_participants', 'authenticated', 'UPDATE', 'guest_display_name'),
    ('public.tournament_point_adjustments', 'authenticated', 'INSERT', 'id, tournament_participant_id, adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5'),
    ('public.tournament_point_adjustments', 'authenticated', 'UPDATE', 'adjustment_points_1, adjustment_points_2, adjustment_points_3, adjustment_points_4, adjustment_points_5'),
    ('public.matches', 'authenticated', 'INSERT', 'id, tournament_id, tournament_rule_id, manual_points_1_title, manual_points_2_title, manual_points_3_title, comment'),
    ('public.matches', 'authenticated', 'UPDATE', 'tournament_rule_id, manual_points_1_title, manual_points_2_title, manual_points_3_title, comment'),
    ('public.match_results', 'authenticated', 'INSERT', 'id, match_id, tournament_participant_id, seat, score, base_points, uma_points, tobi_points, yakitori_points, other_points_1, other_points_2, other_points_3, other_points_4, other_points_5, manual_points_1, manual_points_2, manual_points_3, points, rank'),
    ('public.match_results', 'authenticated', 'UPDATE', 'seat, score, base_points, uma_points, tobi_points, yakitori_points, other_points_1, other_points_2, other_points_3, other_points_4, other_points_5, manual_points_1, manual_points_2, manual_points_3, points, rank')
),
expected as (
  select 'column' as kind, e.table_name || '.' || c.name as object, e.grantee, e.privilege
  from expected_columns e
  cross join lateral pg_catalog.unnest(pg_catalog.string_to_array(e.columns, ', ')) as c (name)
  union all
  select e.kind, e.object, e.grantee, p.privilege
  from expected_list e
  cross join lateral pg_catalog.unnest(pg_catalog.string_to_array(
    case
      when e.privileges = 'ALL'
        then 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN'
      else e.privileges
    end,
    ', '
  )) as p (privilege)
),
schemas as (
  select oid, nspname, nspowner, nspacl
  from pg_catalog.pg_namespace
  where nspname in ('public', 'private')
),
-- acl が null のものは、Postgres 本体の既定（acldefault）が効いている
acls (kind, object, suffix, acl) as (
  select 'schema', s.nspname::text, '',
         coalesce(s.nspacl, pg_catalog.acldefault('n', s.nspowner))
  from schemas s
  union all
  select case c.relkind when 'S' then 'sequence' else 'table' end,
         pg_catalog.format('%I.%I', s.nspname, c.relname), '',
         coalesce(c.relacl, pg_catalog.acldefault(
           case c.relkind when 'S' then 's'::"char" else 'r'::"char" end, c.relowner))
  from pg_catalog.pg_class c
  join schemas s on s.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
  union all
  select 'column', pg_catalog.format('%I.%I.%I', s.nspname, c.relname, a.attname), '', a.attacl
  from pg_catalog.pg_attribute a
  join pg_catalog.pg_class c on c.oid = a.attrelid
  join schemas s on s.oid = c.relnamespace
  where a.attacl is not null and not a.attisdropped
  union all
  select 'function',
         pg_catalog.format('%I.%I(%s)', s.nspname, p.proname, pg_catalog.oidvectortypes(p.proargtypes)),
         case when p.prosecdef then ' (DEFINER)' else '' end,
         coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))
  from pg_catalog.pg_proc p
  join schemas s on s.oid = p.pronamespace
  union all
  -- スキーマを指定しない既定。設定が無ければ Postgres 本体の既定
  select 'default', pg_catalog.format('%s（全スキーマ）', t.label), '',
         coalesce(d.defaclacl, pg_catalog.acldefault(t.acl_type::"char", 'postgres'::regrole))
  from (values ('r', 'r', '表'), ('S', 's', 'シーケンス'), ('f', 'f', '関数')) as t (def_type, acl_type, label)
  left join pg_catalog.pg_default_acl d
    on d.defaclrole = 'postgres'::regrole
   and d.defaclnamespace = 0
   and d.defaclobjtype = t.def_type::"char"
  union all
  select 'default',
         pg_catalog.format('%s（%s）',
           case d.defaclobjtype when 'r' then '表' when 'S' then 'シーケンス' when 'f' then '関数'
             else d.defaclobjtype::text end,
           s.nspname),
         '', d.defaclacl
  from pg_catalog.pg_default_acl d
  join schemas s on s.oid = d.defaclnamespace
  where d.defaclrole = 'postgres'::regrole
),
granted as (
  select a.kind, a.object,
         case x.grantee when 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x.grantee)::text end as grantee,
         x.privilege_type || a.suffix
           || case when x.is_grantable then ' WITH GRANT OPTION' else '' end as privilege
  from acls a
  cross join lateral pg_catalog.aclexplode(a.acl) as x
  where x.grantee = 0
     or pg_catalog.pg_get_userbyid(x.grantee) in ('anon', 'authenticated', 'service_role')
),
actual as (
  select * from granted
  union all
  select a.kind, a.object, '全ロール', '権限なし' || a.suffix
  from acls a
  where a.kind in ('table', 'sequence', 'function')
    and not exists (select 1 from granted g where g.kind = a.kind and g.object = a.object)
  union all
  select 'member', pg_catalog.pg_get_userbyid(m.roleid)::text, pg_catalog.pg_get_userbyid(m.member)::text, 'MEMBER'
  from pg_catalog.pg_auth_members m
  where pg_catalog.pg_get_userbyid(m.member) in ('anon', 'authenticated', 'service_role')
),
problems as (
  select '一覧に無い' as result, d.* from (select * from actual except select * from expected) d
  union all
  select 'DB に無い', d.* from (select * from expected except select * from actual) d
)
select result, kind, object, grantee,
       pg_catalog.string_agg(privilege, ', ' order by privilege) as privileges
from problems
group by result, kind, object, grantee
union all
select 'OK', 'すべて', pg_catalog.format('%s 件が一覧と一致', (select count(*) from expected)), '', ''
where not exists (select 1 from problems)
order by 1, 2, 3, 4
