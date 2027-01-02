"use client";

import { useActionState, useState, type Ref } from "react";
import { NavButton } from "@/components/NavButton";
import {
  ParticipantPicker,
  type TournamentPeople,
} from "@/components/ParticipantPicker";
import {
  blockButtonClass,
  compactButtonClass,
  Field,
  fieldClass,
  RowLink,
  rowTitleClass,
  SectionCard,
  textareaClass,
  TEXTAREA_ROWS,
} from "@/components/ui";
import { useFormCheck } from "@/components/useFormCheck";
import { parseTournamentForm } from "@/lib/domain";
import type { FormState } from "@/lib/data/types";
import type { TournamentDraft } from "@/lib/tournament-draft";

export type TournamentFormRule = {
  id: string;
  name: string;
  detailHref?: string;
  inUse: boolean;
};

export type TournamentFormValues = {
  heldOn: string;
  name: string;
  memo: string;
  members: {
    userId: string;
    displayName: string;
    selected: boolean;
    participantId?: string;
    played?: boolean;
  }[];
  guests: { displayName: string; participantId?: string; played?: boolean }[];
  rules: TournamentFormRule[];
  addRuleHref?: string;
  addParticipantHref?: string;
  addGuestHref?: string;
};

type TournamentFormProps = {
  ref?: Ref<HTMLFormElement>;
  mode: "create" | "edit";
  values: TournamentFormValues;
  action?: (prev: FormState, formData: FormData) => Promise<FormState>;
  hiddenFields?: Record<string, string>;
  removeParticipantAction?: (
    prev: FormState,
    formData: FormData,
  ) => Promise<FormState>;
  tournamentId?: string;
  /** 作成中だけ。入力は values で受け取り、変わったら知らせる */
  onDraftChange?: (patch: Partial<TournamentDraft>) => void;
};

function toDisplayDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) {
    return iso;
  }
  return `${year}/${month}/${day}`;
}

function HeldOnInput({
  value,
  onChange,
}: {
  value: string;
  onChange?: (value: string) => void;
}) {
  const [iso, setIso] = useState(value);
  const current = onChange ? value : iso;
  return (
    <div className="relative mt-1">
      <input
        type="text"
        readOnly
        tabIndex={-1}
        value={toDisplayDate(current)}
        className={`${fieldClass} pointer-events-none mt-0`}
      />
      <input
        type="date"
        name="heldOn"
        value={current}
        lang="ja"
        aria-label="開催日"
        onClick={(event) => {
          // PC の Chrome は、右端のアイコンでしか開かない。ここでは透明なので、どこを押しても開く
          try {
            event.currentTarget.showPicker();
          } catch {
            // 使えないブラウザと、断られたときは、ブラウザの元の動きのままにする
          }
        }}
        onChange={(event) => {
          if (onChange) {
            onChange(event.target.value);
          } else {
            setIso(event.target.value);
          }
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </div>
  );
}

export function TournamentForm({
  ref,
  mode,
  values,
  action,
  hiddenFields,
  removeParticipantAction,
  tournamentId,
  onDraftChange,
}: TournamentFormProps) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action ?? (async () => ({})),
    {},
  );
  const check = useFormCheck(parseTournamentForm);
  const fieldErrors = check.fieldErrors ?? state.fieldErrors;
  const shownPeople: TournamentPeople = {
    userIds: values.members
      .filter((member) => member.selected)
      .map((member) => member.userId),
    guests: values.guests,
  };
  const [ownPeople, setOwnPeople] = useState(shownPeople);
  const people = onDraftChange ? shownPeople : ownPeople;

  function changePeople(next: TournamentPeople) {
    if (onDraftChange) {
      onDraftChange({
        userIds: next.userIds,
        guestNames: next.guests.map((guest) => guest.displayName),
      });
    } else {
      setOwnPeople(next);
    }
  }

  return (
    <form
      ref={ref}
      // 作成中は、ブラウザが前の入力を戻さないようにする
      autoComplete={onDraftChange ? "off" : undefined}
      action={action ? formAction : undefined}
      onSubmit={check.onSubmit}
      className="space-y-6"
    >
      {hiddenFields
        ? Object.entries(hiddenFields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))
        : null}
      <Field label="開催日" error={fieldErrors?.heldOn}>
        <HeldOnInput
          value={values.heldOn}
          onChange={
            onDraftChange ? (heldOn) => onDraftChange({ heldOn }) : undefined
          }
        />
      </Field>
      <Field label="大会名" error={fieldErrors?.name}>
        {onDraftChange ? (
          <input
            type="text"
            name="name"
            value={values.name}
            onChange={(event) => onDraftChange({ name: event.target.value })}
            placeholder="例: 第13回金曜麻雀"
            className={fieldClass}
          />
        ) : (
          <input
            type="text"
            name="name"
            defaultValue={values.name}
            placeholder="例: 第13回金曜麻雀"
            className={fieldClass}
          />
        )}
      </Field>
      <Field label="メモ" error={fieldErrors?.memo}>
        {onDraftChange ? (
          <textarea
            name="memo"
            value={values.memo}
            onChange={(event) => onDraftChange({ memo: event.target.value })}
            rows={TEXTAREA_ROWS}
            className={textareaClass}
          />
        ) : (
          <textarea
            name="memo"
            defaultValue={values.memo}
            rows={TEXTAREA_ROWS}
            className={textareaClass}
          />
        )}
      </Field>
      <ParticipantPicker
        members={values.members}
        people={people}
        onPeopleChange={changePeople}
        addParticipantHref={values.addParticipantHref}
        addGuestHref={values.addGuestHref}
        sendWithForm={Boolean(onDraftChange)}
        removeAction={removeParticipantAction}
        tournamentId={tournamentId}
      />
      <div>
        <SectionCard
          title="ルール"
          action={
            values.addRuleHref ? (
              <NavButton href={values.addRuleHref}>追加</NavButton>
            ) : (
              <button type="button" disabled className={compactButtonClass}>
                追加
              </button>
            )
          }
        >
          <ul className="divide-y divide-line border-t border-line">
            {values.rules.map((rule) => (
              <li key={rule.id}>
                {rule.detailHref ? (
                  <RowLink href={rule.detailHref} label={`${rule.name}の詳細`}>
                    <span className={`block truncate ${rowTitleClass}`}>
                      {rule.name}
                      {rule.inUse ? (
                        <span className="ml-2 text-sm font-normal text-muted">
                          使用中
                        </span>
                      ) : null}
                    </span>
                  </RowLink>
                ) : (
                  <span className={`block truncate py-3 ${rowTitleClass}`}>
                    {rule.name}
                    {rule.inUse ? (
                      <span className="ml-2 text-sm font-normal text-muted">
                        使用中
                      </span>
                    ) : null}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
        <p className="mt-3 px-1 text-sm text-muted">
          大会のルールを追加します。使用中は修正できません。
        </p>
      </div>
      {state.formError ? (
        <p className="text-sm text-muted">{state.formError}</p>
      ) : null}
      <button
        type={action ? "submit" : "button"}
        disabled={pending}
        className={`${blockButtonClass} disabled:opacity-60`}
      >
        {mode === "create" ? "作成する" : "保存する"}
      </button>
    </form>
  );
}
