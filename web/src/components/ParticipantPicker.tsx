"use client";

import { startTransition, useActionState } from "react";
import { NavButton } from "@/components/NavButton";
import {
  compactButtonClass,
  rowTitleClass,
  SectionCard,
} from "@/components/ui";
import type { FormState } from "@/lib/data/types";

const PLAYED_NOTE = "試合に出ている人は外せません。";

export type CommunityMember = {
  userId: string;
  displayName: string;
  participantId?: string;
  played?: boolean;
};

type GuestRow = {
  displayName: string;
  participantId?: string;
  played?: boolean;
};

export type TournamentPeople = {
  userIds: string[];
  guests: GuestRow[];
};

type ParticipantPickerProps = {
  members: CommunityMember[];
  people: TournamentPeople;
  onPeopleChange: (people: TournamentPeople) => void;
  addParticipantHref?: string;
  addGuestHref?: string;
  /** 作成のフォームと一緒に送る。編集では、外した時点で保存する */
  sendWithForm: boolean;
  removeAction?: (prev: FormState, formData: FormData) => Promise<FormState>;
  tournamentId?: string;
};

export function ParticipantPicker({
  members,
  people,
  onPeopleChange,
  addParticipantHref,
  addGuestHref,
  sendWithForm,
  removeAction,
  tournamentId,
}: ParticipantPickerProps) {
  const { userIds: selectedIds, guests } = people;
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    removeAndRestoreOnError,
    {},
  );

  // 先に一覧から外しているので、保存できなかったら元に戻す。
  // 保存が終わるまで「外す」は無効なので、この時点の一覧に戻せばよい
  async function removeAndRestoreOnError(prev: FormState, formData: FormData) {
    const result = removeAction ? await removeAction(prev, formData) : {};
    if (result.formError) {
      onPeopleChange(people);
    }
    return result;
  }

  const selectedMembers = members.filter((member) =>
    selectedIds.includes(member.userId),
  );
  const hasPlayedMember = selectedMembers.some((member) => member.played);
  const hasPlayedGuest = guests.some((guest) => guest.played);
  const availableCount = members.length - selectedIds.length;

  function removeMember(userId: string) {
    onPeopleChange({
      userIds: selectedIds.filter((id) => id !== userId),
      guests,
    });
  }

  function removeGuest(participantId: string | undefined, index: number) {
    const next = participantId
      ? guests.filter((guest) => guest.participantId !== participantId)
      : guests.filter((_, guestIndex) => guestIndex !== index);
    onPeopleChange({ userIds: selectedIds, guests: next });
  }

  function persistRemove(participantId: string | undefined) {
    if (!removeAction || !tournamentId || !participantId) {
      return;
    }
    startTransition(() => {
      const formData = new FormData();
      formData.set("tournamentId", tournamentId);
      formData.set("participantId", participantId);
      formAction(formData);
    });
  }

  return (
    <>
      <div>
        <SectionCard
          title="参加者"
          action={
            addParticipantHref && availableCount > 0 ? (
              <NavButton href={addParticipantHref}>追加</NavButton>
            ) : (
              <button type="button" disabled className={compactButtonClass}>
                追加
              </button>
            )
          }
        >
          {selectedMembers.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {selectedMembers.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  {sendWithForm ? (
                    <input type="hidden" name="userId" value={member.userId} />
                  ) : null}
                  <span className={`min-w-0 truncate ${rowTitleClass}`}>
                    {member.displayName}
                  </span>
                  <button
                    type="button"
                    disabled={pending || member.played}
                    onClick={() => {
                      removeMember(member.userId);
                      persistRemove(member.participantId);
                    }}
                    className="shrink-0 text-sm text-muted disabled:text-line"
                  >
                    外す
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
        <p className="mt-3 px-1 text-sm text-muted">
          麻雀グループのメンバーから、参加者を追加します。
          {hasPlayedMember ? PLAYED_NOTE : null}
        </p>
      </div>

      <div>
        <SectionCard
          title="ゲスト参加者"
          action={
            addGuestHref ? (
              <NavButton href={addGuestHref}>追加</NavButton>
            ) : (
              <button type="button" disabled className={compactButtonClass}>
                追加
              </button>
            )
          }
        >
          {guests.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {guests.map((guest, index) => (
                <li
                  key={guest.participantId ?? `guest-${index}`}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  {sendWithForm && guest.displayName ? (
                    <input
                      type="hidden"
                      name="guestName"
                      value={guest.displayName}
                    />
                  ) : null}
                  <span className={`min-w-0 truncate ${rowTitleClass}`}>
                    {guest.displayName || "（未入力）"}
                  </span>
                  <button
                    type="button"
                    disabled={pending || guest.played}
                    onClick={() => {
                      removeGuest(guest.participantId, index);
                      persistRemove(guest.participantId);
                    }}
                    className="shrink-0 text-sm text-muted disabled:text-line"
                  >
                    外す
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </SectionCard>
        <p className="mt-3 px-1 text-sm text-muted">
          アカウントを持っていない人を、名前だけで追加します。
          {hasPlayedGuest ? PLAYED_NOTE : null}
        </p>
      </div>
      {state.formError ? (
        <p className="text-sm text-muted">{state.formError}</p>
      ) : null}
    </>
  );
}
