-- 034: Auth の利用者のメールアドレスは変えない。正は docs/er.md の「Auth の利用者」。

CREATE FUNCTION private.trg_keep_account_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- PT403 は、Auth が状態コード 403 にして返す
  RAISE EXCEPTION 'メールアドレスは変えられません。' USING ERRCODE = 'PT403';
END;
$$;

REVOKE ALL ON FUNCTION private.trg_keep_account_email() FROM PUBLIC;

-- 見るのは email だけ。申し込みの記録（email_change など）まで断ると、Auth が送信の日時を残せない
CREATE TRIGGER trg_keep_account_email
  BEFORE UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (NEW.email IS DISTINCT FROM OLD.email)
  EXECUTE FUNCTION private.trg_keep_account_email();
