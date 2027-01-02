import { requiredTrimmed } from "@/lib/domain/text";

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** 範囲の正は docs/er.md の「値の範囲」。YYYY-MM-DD は文字列のまま比べられる */
const HELD_ON_MIN = "1900-01-01";
const HELD_ON_MAX = "2100-12-31";

function isCalendarDate(ymd: string): boolean {
  const date = new Date(`${ymd}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === ymd
  );
}

export function parseHeldOn(
  value: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, error: "開催日を入力してください。" };
  }
  if (!YMD.test(trimmed) || !isCalendarDate(trimmed)) {
    return { ok: false, error: "開催日を入力してください。" };
  }
  if (trimmed < HELD_ON_MIN || trimmed > HELD_ON_MAX) {
    return {
      ok: false,
      error: "開催日は1900年から2100年までで入力してください。",
    };
  }
  return { ok: true, value: trimmed };
}

export function parseTournamentName(
  value: string,
): { ok: true; value: string } | { ok: false; error: string } {
  return requiredTrimmed(value, "大会名を入力してください。");
}

export function parseGuestName(
  value: string,
  existing: string[],
): { ok: true; value: string } | { ok: false; error: string } {
  const parsed = requiredTrimmed(value, "表示名を入力してください。");
  if (!parsed.ok) {
    return parsed;
  }
  if (existing.includes(parsed.value)) {
    return { ok: false, error: "同じ名前のゲストがいます。" };
  }
  return parsed;
}
