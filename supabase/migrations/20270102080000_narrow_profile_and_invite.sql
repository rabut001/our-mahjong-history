-- 030: profiles の読める列を絞り、招待コードの発行を issue_invite_code だけにする。
-- get_own_profile と issue_invite_code を使うアプリが出た後に反映する。

REVOKE SELECT ON public.profiles FROM authenticated;
GRANT SELECT (id, display_name, comment, avatar_url) ON public.profiles TO authenticated;

REVOKE INSERT ON public.community_invite_codes FROM authenticated;

-- 所属の判定は issue_invite_code が行う
DROP TRIGGER trg_invite_issuer_is_member ON public.community_invite_codes;
DROP FUNCTION private.trg_invite_code_issuer_is_member();
