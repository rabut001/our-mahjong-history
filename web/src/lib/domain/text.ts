import { NAME_MAX_LENGTH, TEXT_MAX_LENGTH } from "@/lib/domain/limits";

export const WITHDRAWN_DISPLAY_NAME = "退会済みユーザ";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * 見える文字。空白、改行、制御文字、ゼロ幅の文字、空白に見える文字のどれでもないもの。
 * DB の private.is_name と同じ並びにする
 */
const VISIBLE =
  /[^\u0000-\u0020\u007F-\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u2028-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB\u{E0000}-\u{E0FFF}]/u;

/** 前後の空白を除き、改行を LF にそろえる。フォームの送信は改行を CRLF にする */
function normalize(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

/** DB の char_length と同じ数え方。String の length は、絵文字などを 2 と数える */
export function textLength(value: string): number {
  return [...value].length;
}

function withinLength(
  value: string,
  label: string,
  max: number,
): Parsed<string> {
  const length = textLength(value);
  if (length > max) {
    return {
      ok: false,
      error: `${label}は${max.toLocaleString("ja-JP")}文字までで入力してください（今は${length.toLocaleString("ja-JP")}文字）。`,
    };
  }
  return { ok: true, value };
}

export function hasVisibleText(value: string): boolean {
  return VISIBLE.test(value);
}

/** 必須の名前 */
export function parseName(
  value: string,
  label: string,
  emptyMessage = `${label}を入力してください。`,
): Parsed<string> {
  const name = normalize(value);
  if (!hasVisibleText(name)) {
    return { ok: false, error: emptyMessage };
  }
  return withinLength(name, label, NAME_MAX_LENGTH);
}

function parseOptional(
  value: string,
  label: string,
  max: number,
): Parsed<string | null> {
  const text = normalize(value);
  return text === ""
    ? { ok: true, value: null }
    : withinLength(text, label, max);
}

/** 空なら使わない枠になる、項目の名称とタイトル */
export function parseOptionalName(
  value: string,
  label: string,
): Parsed<string | null> {
  return parseOptional(value, label, NAME_MAX_LENGTH);
}

/** コメントとメモ */
export function parseOptionalText(
  value: string,
  label: string,
): Parsed<string | null> {
  return parseOptional(value, label, TEXT_MAX_LENGTH);
}

export function parseDisplayName(value: string): Parsed<string> {
  const parsed = parseName(value, "表示名");
  if (parsed.ok && parsed.value === WITHDRAWN_DISPLAY_NAME) {
    return { ok: false, error: "この表示名は使えません。" };
  }
  return parsed;
}

export function parseCommunityName(value: string): Parsed<string> {
  return parseName(value, "麻雀グループ名");
}
