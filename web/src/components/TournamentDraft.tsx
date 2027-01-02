"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { AddGuestForm } from "@/components/AddGuestForm";
import { AddParticipantsForm } from "@/components/AddParticipantsForm";
import {
  TournamentForm,
  type TournamentFormRule,
} from "@/components/TournamentForm";
import type { FormState } from "@/lib/data/types";
import { parseGuestName } from "@/lib/domain";
import {
  tournamentDraftOf,
  updateTournamentDraft,
  type StoredTournamentDraft,
  type TournamentDraft,
} from "@/lib/tournament-draft";

type DraftContextValue = {
  stored: StoredTournamentDraft | null;
  update: (viewerId: string, patch: Partial<TournamentDraft>) => void;
};

const DraftContext = createContext<DraftContextValue | null>(null);

/** 作成画面と作成中の追加画面の layout に置く。その外へ出ると消える */
export function TournamentDraftProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<StoredTournamentDraft | null>(null);
  const update = useCallback(
    (viewerId: string, patch: Partial<TournamentDraft>) =>
      setStored((current) => updateTournamentDraft(current, viewerId, patch)),
    [],
  );
  return <DraftContext value={{ stored, update }}>{children}</DraftContext>;
}

function useTournamentDraft(viewerId: string) {
  const context = useContext(DraftContext);
  if (!context) {
    throw new Error("TournamentDraftProvider の外では使えません。");
  }
  const { stored, update } = context;
  return {
    draft: tournamentDraftOf(stored, viewerId),
    update: useCallback(
      (patch: Partial<TournamentDraft>) => update(viewerId, patch),
      [update, viewerId],
    ),
  };
}

type Member = { userId: string; displayName: string };

type NewTournamentFormProps = {
  viewerId: string;
  communityId: string;
  path: string;
  today: string;
  members: Member[];
  rules: TournamentFormRule[];
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
};

export function NewTournamentForm({
  viewerId,
  communityId,
  path,
  today,
  members,
  rules,
  action,
}: NewTournamentFormProps) {
  const { draft, update } = useTournamentDraft(viewerId);
  const formRef = useRef<HTMLFormElement>(null);
  const started = draft.heldOn !== null;

  // JavaScript の読み込み前に入れたものも下書きに入れる。描き直しで消えないように、先に読む。
  // 開催日もここで決まり、追加画面にいる間に日付が変わっても動かない
  useLayoutEffect(() => {
    if (started || !formRef.current) {
      return;
    }
    const typed = new FormData(formRef.current);
    update({
      heldOn: String(typed.get("heldOn") ?? ""),
      name: String(typed.get("name") ?? ""),
      memo: String(typed.get("memo") ?? ""),
    });
  }, [started, update]);

  const selected = new Set(draft.userIds);
  return (
    <TournamentForm
      ref={formRef}
      mode="create"
      action={action}
      hiddenFields={{ communityId }}
      onDraftChange={update}
      values={{
        heldOn: draft.heldOn ?? today,
        name: draft.name,
        memo: draft.memo,
        members: members.map((member) => ({
          ...member,
          selected: selected.has(member.userId),
        })),
        guests: draft.guestNames.map((displayName) => ({ displayName })),
        rules,
        addRuleHref: `${path}/rules`,
        addParticipantHref: `${path}/participants`,
        addGuestHref: `${path}/guests`,
      }}
    />
  );
}

export function NewTournamentParticipantsForm({
  viewerId,
  returnPath,
  members,
}: {
  viewerId: string;
  returnPath: string;
  members: Member[];
}) {
  const router = useRouter();
  const { draft, update } = useTournamentDraft(viewerId);

  async function addToDraft(
    _prev: FormState,
    formData: FormData,
  ): Promise<FormState> {
    const added = formData.getAll("userId").map(String);
    if (added.length > 0) {
      update({ userIds: [...new Set([...draft.userIds, ...added])] });
      router.push(returnPath);
    }
    return {};
  }

  return (
    <AddParticipantsForm
      members={members.filter(
        (member) => !draft.userIds.includes(member.userId),
      )}
      action={addToDraft}
    />
  );
}

export function NewTournamentGuestForm({
  viewerId,
  returnPath,
}: {
  viewerId: string;
  returnPath: string;
}) {
  const router = useRouter();
  const { draft, update } = useTournamentDraft(viewerId);

  async function addToDraft(
    _prev: FormState,
    formData: FormData,
  ): Promise<FormState> {
    const parsed = parseGuestName(
      String(formData.get("displayName") ?? ""),
      draft.guestNames,
    );
    if (!parsed.ok) {
      return { fieldErrors: { displayName: parsed.error } };
    }
    update({ guestNames: [...draft.guestNames, parsed.value] });
    router.push(returnPath);
    return {};
  }

  return <AddGuestForm action={addToDraft} />;
}
