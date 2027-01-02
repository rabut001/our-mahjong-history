import {
  isInRange,
  POINT_RANGE,
  POINT_RANGE_MESSAGE,
  SCORE_RANGE,
  SCORE_RANGE_MESSAGE,
  SEAT_ORDER,
  type ScoreRow,
  type Seat,
} from "@/lib/domain";
import { isUuid } from "@/lib/data/helpers";

/**
 * 試合と補正のフォームが送る JSON を、型と範囲を確かめて読む。
 * 形が違うものは画面からは来ないので、場所は伝えない。
 */
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const UNREADABLE = "入力を読み取れませんでした。";
const MANUAL_COUNT = 3;
const OTHER_COUNT = 5;
const ADJUSTMENT_COUNT = 5;

function failed(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function parseJson(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") {
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNumberList(value: unknown, length: number): value is number[] {
  return (
    Array.isArray(value) && value.length === length && value.every(isNumber)
  );
}

function isSeat(value: unknown): value is Seat {
  return SEAT_ORDER.some((seat) => seat === value);
}

function parsePlayer(value: unknown): Parsed<ScoreRow> {
  if (!isRecord(value)) {
    return failed(UNREADABLE);
  }
  const {
    participantId,
    seat,
    score,
    tobiPoints,
    yakitoriPoints,
    otherPoints,
    manualPoints,
    baseOverride,
    umaOverride,
  } = value;
  if (
    typeof participantId !== "string" ||
    !isUuid(participantId) ||
    !isSeat(seat) ||
    !isNumber(score) ||
    !isNumber(tobiPoints) ||
    !isNumber(yakitoriPoints) ||
    !isNumberList(otherPoints, OTHER_COUNT) ||
    !isNumberList(manualPoints, MANUAL_COUNT) ||
    !(baseOverride === null || isNumber(baseOverride)) ||
    !isNumber(umaOverride)
  ) {
    return failed(UNREADABLE);
  }
  if (!Number.isInteger(score) || !isInRange(score, SCORE_RANGE)) {
    return failed(SCORE_RANGE_MESSAGE);
  }
  const points = [
    tobiPoints,
    yakitoriPoints,
    ...otherPoints,
    ...manualPoints,
    baseOverride ?? 0,
    umaOverride,
  ];
  if (!points.every((point) => isInRange(point, POINT_RANGE))) {
    return failed(POINT_RANGE_MESSAGE);
  }
  return {
    ok: true,
    value: {
      participantId: participantId.toLowerCase(),
      seat,
      score,
      tobiPoints,
      yakitoriPoints,
      otherPoints,
      manualPoints,
      baseOverride,
      umaOverride,
    },
  };
}

export function parseMatchPlayers(
  raw: FormDataEntryValue | null,
  playerCount: 3 | 4,
): Parsed<ScoreRow[]> {
  const list = parseJson(raw);
  if (!Array.isArray(list)) {
    return failed(UNREADABLE);
  }
  if (list.length !== playerCount) {
    return failed("人数がルールと一致しません。");
  }
  const players: ScoreRow[] = [];
  for (const item of list) {
    const player = parsePlayer(item);
    if (!player.ok) {
      return player;
    }
    players.push(player.value);
  }
  if (playerCount === 3 && players.some((player) => player.seat === "north")) {
    return failed("三麻では北家を使えません。");
  }
  if (new Set(players.map((player) => player.seat)).size !== players.length) {
    return failed("家が重複しています。");
  }
  if (
    new Set(players.map((player) => player.participantId)).size !==
    players.length
  ) {
    return failed("参加者が重複しています。");
  }
  return { ok: true, value: players };
}

function parseTitles(
  raw: FormDataEntryValue | null,
  count: number,
): Parsed<string[]> {
  const list = parseJson(raw);
  if (
    !Array.isArray(list) ||
    list.length !== count ||
    !list.every((title): title is string => typeof title === "string")
  ) {
    return failed(UNREADABLE);
  }
  return { ok: true, value: list };
}

export function parseManualTitles(
  raw: FormDataEntryValue | null,
): Parsed<string[]> {
  return parseTitles(raw, MANUAL_COUNT);
}

export function parseAdjustmentTitles(
  raw: FormDataEntryValue | null,
): Parsed<string[]> {
  return parseTitles(raw, ADJUSTMENT_COUNT);
}

export function parseAdjustmentAmounts(
  raw: FormDataEntryValue | null,
): Parsed<{ participantId: string; amounts: number[] }[]> {
  const record = parseJson(raw);
  if (!isRecord(record)) {
    return failed(UNREADABLE);
  }
  const rows: { participantId: string; amounts: number[] }[] = [];
  for (const [participantId, amounts] of Object.entries(record)) {
    if (!isUuid(participantId) || !isNumberList(amounts, ADJUSTMENT_COUNT)) {
      return failed(UNREADABLE);
    }
    if (!amounts.every((amount) => isInRange(amount, POINT_RANGE))) {
      return failed(POINT_RANGE_MESSAGE);
    }
    rows.push({ participantId, amounts });
  }
  return { ok: true, value: rows };
}
