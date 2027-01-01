import { describe, expect, it } from "vitest";
import {
  EMPTY_TOURNAMENT_DRAFT,
  tournamentDraftOf,
  updateTournamentDraft,
} from "./tournament-draft";

describe("大会を作る途中の下書き", () => {
  it("何も入れていなければ空", () => {
    expect(tournamentDraftOf(null, "user-a")).toEqual(EMPTY_TOURNAMENT_DRAFT);
  });

  it("変えた項目だけが変わり、ほかは残る", () => {
    const first = updateTournamentDraft(null, "user-a", {
      name: "夏大会",
      guestNames: ["山田"],
    });
    const second = updateTournamentDraft(first, "user-a", { memo: "昼から" });
    expect(tournamentDraftOf(second, "user-a")).toEqual({
      ...EMPTY_TOURNAMENT_DRAFT,
      name: "夏大会",
      memo: "昼から",
      guestNames: ["山田"],
    });
  });

  it("空にした開催日は、入れていない開催日と区別する", () => {
    const stored = updateTournamentDraft(null, "user-a", { heldOn: "" });
    expect(tournamentDraftOf(stored, "user-a").heldOn).toBe("");
    expect(EMPTY_TOURNAMENT_DRAFT.heldOn).toBeNull();
  });

  it("違う人には空に見え、その人が入れると前の人の分は消える", () => {
    const first = updateTournamentDraft(null, "user-a", {
      name: "夏大会",
      guestNames: ["山田"],
    });
    expect(tournamentDraftOf(first, "user-b")).toEqual(EMPTY_TOURNAMENT_DRAFT);

    const second = updateTournamentDraft(first, "user-b", { memo: "夜から" });
    expect(tournamentDraftOf(second, "user-b")).toEqual({
      ...EMPTY_TOURNAMENT_DRAFT,
      memo: "夜から",
    });
    expect(tournamentDraftOf(second, "user-a")).toEqual(EMPTY_TOURNAMENT_DRAFT);
  });
});
