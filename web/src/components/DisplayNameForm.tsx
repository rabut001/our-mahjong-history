"use client";

import { useActionState } from "react";
import { AppHeader, HeaderIconButton } from "@/components/AppHeader";
import { ChevronLeftIcon } from "@/components/NavIcons";
import { Field, blockButtonClass, fieldClass } from "@/components/ui";
import { useFormCheck } from "@/components/useFormCheck";
import { signOutToLoginAction } from "@/lib/data/auth-actions";
import type { FormState } from "@/lib/data/types";
import { parseDisplayNameForm } from "@/lib/domain";

type DisplayNameFormProps = {
  next: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
};

export function DisplayNameForm({ next, action }: DisplayNameFormProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const check = useFormCheck(parseDisplayNameForm);
  const fieldErrors = check.fieldErrors ?? state.fieldErrors;

  return (
    <>
      <AppHeader
        title="表示名の登録"
        back={
          <HeaderIconButton
            label="戻る"
            onClick={() => {
              void signOutToLoginAction();
            }}
          >
            <ChevronLeftIcon />
          </HeaderIconButton>
        }
        showHome={false}
      />
      <main className="px-4 py-4">
        <p className="text-sm leading-6">はじめての登録です。</p>
        <p className="mt-2 text-sm leading-6 text-muted">
          LINEやGoogleで使ったことがある方は、ここで登録すると、別の人として登録されます。戻って、その方法でログインしてください。
        </p>
        <form
          action={formAction}
          onSubmit={check.onSubmit}
          className="mt-6 space-y-6"
        >
          <input type="hidden" name="next" value={next} />
          <div>
            <Field label="表示名" error={fieldErrors?.displayName}>
              <input
                type="text"
                name="displayName"
                autoComplete="nickname"
                placeholder="例: 山田"
                className={fieldClass}
              />
            </Field>
            <p className="mt-2 text-sm leading-6 text-muted">
              同じ麻雀グループの人に見える名前です。後から変えられます。
            </p>
          </div>
          {state.formError ? (
            <p className="text-sm text-muted">{state.formError}</p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className={`${blockButtonClass} disabled:opacity-60`}
          >
            登録する
          </button>
        </form>
        <form action={signOutToLoginAction} className="mt-8 text-center">
          <button type="submit" className="text-sm text-muted underline">
            戻って、ほかの方法でログインする
          </button>
        </form>
      </main>
    </>
  );
}
