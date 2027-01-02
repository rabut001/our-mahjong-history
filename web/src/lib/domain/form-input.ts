import {
  parseCommunityName,
  parseDisplayName,
  parseOptionalText,
  type Parsed,
} from "@/lib/domain/text";
import {
  parseHeldOn,
  parseTournamentName,
} from "@/lib/domain/tournament-input";

/** 入力欄ごとの検査。画面（送信の前）と Server Action で同じものを使う */
export type ParsedForm<T> =
  | { ok: true; value: T }
  | { ok: false; fieldErrors: { [K in keyof T]?: string } };

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "");
}

function collect<T extends object>(fields: {
  [K in keyof T]: Parsed<T[K]>;
}): ParsedForm<T> {
  const value: Partial<T> = {};
  const fieldErrors: { [K in keyof T]?: string } = {};
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const field = fields[key];
    if (field.ok) {
      value[key] = field.value;
    } else {
      fieldErrors[key] = field.error;
    }
  }
  return Object.keys(fieldErrors).length > 0
    ? { ok: false, fieldErrors }
    : { ok: true, value: value as T };
}

export function parseProfileForm(formData: FormData) {
  return collect<{ displayName: string; comment: string | null }>({
    displayName: parseDisplayName(text(formData, "displayName")),
    comment: parseOptionalText(text(formData, "comment"), "コメント"),
  });
}

/** 登録した人が、初めに表示名だけを決める */
export function parseDisplayNameForm(formData: FormData) {
  return collect<{ displayName: string }>({
    displayName: parseDisplayName(text(formData, "displayName")),
  });
}

export function parseCommunityForm(formData: FormData) {
  return collect<{ name: string; comment: string | null }>({
    name: parseCommunityName(text(formData, "name")),
    comment: parseOptionalText(text(formData, "comment"), "コメント"),
  });
}

export function parseTournamentForm(formData: FormData) {
  return collect<{ heldOn: string; name: string; memo: string | null }>({
    heldOn: parseHeldOn(text(formData, "heldOn")),
    name: parseTournamentName(text(formData, "name")),
    memo: parseOptionalText(text(formData, "memo"), "メモ"),
  });
}
