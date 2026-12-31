-- 026: 未ログインの anon が、DEFINER の RPC を EXECUTE できないようにする。
-- 既定の権限で anon に直接 EXECUTE が付く環境では、PUBLIC から外しただけでは残る。

REVOKE EXECUTE ON FUNCTION public.create_community(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_community(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.leave_community(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.withdraw_account() FROM anon;
