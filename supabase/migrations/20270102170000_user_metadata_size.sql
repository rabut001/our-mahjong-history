-- 032: 認証の側に残る、登録のときの情報（user_metadata）の大きさ。正は docs/er.md の「登録のときに届く情報の大きさ」。

-- 引数: 上限（JSON の文字列にしたときのバイト数）。
-- 前より大きくならない更新は、上限を超えていても通す。ログインで同じ内容を書き直すときに止めない
CREATE FUNCTION private.trg_limit_user_metadata()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  max_bytes constant integer := TG_ARGV[0];
  new_bytes constant integer := octet_length(NEW.raw_user_meta_data::text);
BEGIN
  IF new_bytes > max_bytes
    AND (TG_OP = 'INSERT' OR new_bytes > coalesce(octet_length(OLD.raw_user_meta_data::text), 0))
  THEN
    -- PT413 は、Auth が状態コード 413 にして返す
    RAISE EXCEPTION 'user_metadata が大きすぎます。' USING ERRCODE = 'PT413';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.trg_limit_user_metadata() FROM PUBLIC;

CREATE TRIGGER trg_limit_user_metadata_on_insert
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.trg_limit_user_metadata('10000');

-- Google / LINE でのログインは、今ある情報に、届いた情報を足して書く。
-- 登録のときの上限まで入っていても足せるよう、上限を 2 倍にする
CREATE TRIGGER trg_limit_user_metadata_on_update
  BEFORE UPDATE OF raw_user_meta_data ON auth.users
  FOR EACH ROW
  WHEN (NEW.raw_user_meta_data IS DISTINCT FROM OLD.raw_user_meta_data)
  EXECUTE FUNCTION private.trg_limit_user_metadata('20000');
