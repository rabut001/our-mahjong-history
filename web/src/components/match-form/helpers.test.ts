import { describe, expect, it } from "vitest";
import { emptyPlayer, packManualPoints } from "./helpers";

const player = (id: string, manualPoints: [number, number, number]) => ({
  ...emptyPlayer({ id, name: id }, "east"),
  manualPoints,
});

describe("packManualPoints", () => {
  it("値だけの行と、前の行が空のタイトルの行も、詰めて見えるようにする", () => {
    const packed = packManualPoints(
      ["", "", "席順"],
      [player("a", [0, 5, 1]), player("b", [0, 0, 2])],
    );
    expect(packed.count).toBe(2);
    expect(packed.titles).toEqual(["", "席順", ""]);
    expect(packed.players.map((item) => item.manualPoints)).toEqual([
      [5, 1, 0],
      [0, 2, 0],
    ]);
  });

  it("試合個別を使っていなければ、行を出さない", () => {
    expect(packManualPoints(["", "", ""], [])).toEqual({
      titles: ["", "", ""],
      players: [],
      count: 0,
    });
  });
});
