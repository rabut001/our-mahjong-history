-- 034: Auth の利用者は、パスワードを持たない。正は docs/er.md の「Auth の利用者」。

-- 断らずに空にする。Auth は、コードでの登録でも、使わないパスワードを作って書く
CREATE FUNCTION private.trg_clear_password()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.encrypted_password := NULL;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_clear_password() FROM PUBLIC;

CREATE TRIGGER trg_clear_password
  BEFORE INSERT OR UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_clear_password();
