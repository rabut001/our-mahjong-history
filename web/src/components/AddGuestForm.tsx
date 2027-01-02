"use client";

import { useActionState, useState } from "react";
import { Field, fieldClass, blockButtonClass } from "@/components/ui";
import type { FormState } from "@/lib/data/types";

type AddGuestFormProps = {
  tournamentId?: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
};

export function AddGuestForm({ tournamentId, action }: AddGuestFormProps) {
  const [name, setName] = useState("");
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    {},
  );

  return (
    <form action={formAction} className="space-y-6">
      {tournamentId ? (
        <input type="hidden" name="tournamentId" value={tournamentId} />
      ) : null}
      <Field label="表示名" error={state.fieldErrors?.displayName}>
        <input
          type="text"
          name="displayName"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例: 山田"
          className={fieldClass}
        />
      </Field>
      <p className="text-sm text-muted">
        アカウントを持っていない人を、名前だけで追加します。
      </p>
      {state.formError ? (
        <p className="text-sm text-muted">{state.formError}</p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className={`${blockButtonClass} disabled:opacity-60`}
      >
        追加する
      </button>
    </form>
  );
}
