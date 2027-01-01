// 決まりは docs/ui/tournament.md の「作成中の下書き」
export type TournamentDraft = {
  /** まだ決めていなければ null。画面が今日を入れる */
  heldOn: string | null;
  name: string;
  memo: string;
  userIds: string[];
  guestNames: string[];
};

export type StoredTournamentDraft = {
  viewerId: string;
  draft: TournamentDraft;
};

export const EMPTY_TOURNAMENT_DRAFT: TournamentDraft = {
  heldOn: null,
  name: "",
  memo: "",
  userIds: [],
  guestNames: [],
};

export function tournamentDraftOf(
  stored: StoredTournamentDraft | null,
  viewerId: string,
): TournamentDraft {
  return stored?.viewerId === viewerId ? stored.draft : EMPTY_TOURNAMENT_DRAFT;
}

export function updateTournamentDraft(
  stored: StoredTournamentDraft | null,
  viewerId: string,
  patch: Partial<TournamentDraft>,
): StoredTournamentDraft {
  return {
    viewerId,
    draft: { ...tournamentDraftOf(stored, viewerId), ...patch },
  };
}
