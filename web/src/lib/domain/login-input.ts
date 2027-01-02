import type { Parsed } from "@/lib/domain/text";

/** 届くコードの桁数。supabase/config.toml の otp_length と同じ */
const CODE_LENGTH = 8;

export function parseEmail(value: string): Parsed<string> {
  const email = value.trim();
  if (!email) {
    return { ok: false, error: "メールアドレスを入力してください。" };
  }
  // 細かい決まりは Auth が見る。ここでは打ち間違いだけを知らせる
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "メールアドレスの形を確かめてください。" };
  }
  return { ok: true, value: email };
}

/** 全角の数字と、区切りの空白やハイフンも受け付ける */
export function parseLoginCode(value: string): Parsed<string> {
  const code = value.normalize("NFKC").replace(/[\s\p{Pd}\p{Cf}ー]/gu, "");
  if (!code) {
    return { ok: false, error: "コードを入力してください。" };
  }
  if (!new RegExp(`^[0-9]{${CODE_LENGTH}}$`).test(code)) {
    return {
      ok: false,
      error: `メールに届いた${CODE_LENGTH}桁の数字を入力してください。`,
    };
  }
  return { ok: true, value: code };
}
