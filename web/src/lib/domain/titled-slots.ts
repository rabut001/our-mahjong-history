import { hasVisibleText, parseName, type Parsed } from "@/lib/domain/text";

/** タイトルを付けて使う枠。values は人ごとで、titles と同じ並び */
type TitledSlots = { titles: (string | null)[]; values: number[][] };

export const MANUAL_TITLE_MESSAGE =
  "ポイントを入れた行には、タイトルを入力してください。使わない行は、ポイントを消してください。";
export const ADJUSTMENT_TITLE_MESSAGE =
  "ポイントを入れた列には、タイトルを入力してください。使わない列は、ポイントを消してください。";

/** タイトルか、0 でない値のある枠を前に詰める。タイトルと全員の値は、組のまま動かす */
export function packTitledSlots({ titles, values }: TitledSlots): {
  titles: (string | null)[];
  values: number[][];
  /** 使っている枠の数。後ろの残りは空 */
  count: number;
} {
  const used = titles.flatMap((title, index) =>
    hasVisibleText(title ?? "") || values.some((row) => (row[index] ?? 0) !== 0)
      ? [index]
      : [],
  );
  return {
    titles: titles.map((_, slot) => titles[used[slot] ?? -1] ?? null),
    values: values.map((row) =>
      titles.map((_, slot) => row[used[slot] ?? -1] ?? 0),
    ),
    count: used.length,
  };
}

/** 空の枠を詰め、残った枠のすべてにタイトルがあることを確かめる。画面と Server Action で同じものを使う */
export function parseTitledSlots(
  slots: TitledSlots,
  missingMessage: string,
): Parsed<TitledSlots> {
  const { titles, values, count } = packTitledSlots(slots);
  const names: (string | null)[] = titles.map(() => null);
  for (const [index, title] of titles.slice(0, count).entries()) {
    const name = parseName(title ?? "", "タイトル", missingMessage);
    if (!name.ok) {
      return name;
    }
    names[index] = name.value;
  }
  return { ok: true, value: { titles: names, values } };
}
