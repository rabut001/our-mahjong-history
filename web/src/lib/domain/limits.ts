/** 数の範囲。正は docs/er.md の「値の範囲」で、DB の CHECK と同じ */
type Range = { min: number; max: number };

export const SCORE_RANGE: Range = { min: -1_000_000, max: 1_000_000 };
export const RULE_SCORE_RANGE: Range = { min: 0, max: 1_000_000 };
export const POINT_RANGE: Range = { min: -100_000, max: 100_000 };
export const RATE_RANGE: Range = { min: 0, max: 1_000 };

export const SCORE_RANGE_MESSAGE =
  "素点は-1,000,000〜1,000,000の整数で入力してください。";
export const POINT_RANGE_MESSAGE =
  "ポイントは-100,000〜100,000で入力してください。";

/** NaN と無限大は範囲の外になる */
export function isInRange(value: number, range: Range): boolean {
  return value >= range.min && value <= range.max;
}

/** 文字の長さ。正は docs/er.md の「文字の長さ」で、DB の CHECK と同じ */
export const NAME_MAX_LENGTH = 50;
export const TEXT_MAX_LENGTH = 1_000;

/** 大会の参加者（ゲストを含む）。正は docs/er.md の「件数の上限」で、DB の trigger と同じ */
export const PARTICIPANT_MAX = 200;
