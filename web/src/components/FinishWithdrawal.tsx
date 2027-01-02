"use client";

import { useActionState } from "react";
import { blockButtonClass } from "@/components/ui";
import { signOutEverywhereAction } from "@/lib/data/auth-actions";
import type { FormState } from "@/lib/data/types";

type FinishWithdrawalProps = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
};

export function FinishWithdrawal({ action }: FinishWithdrawalProps) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <>
      <p className="font-medium">前回の退会が完了していません。</p>
      <p className="mt-2 text-sm leading-6 text-muted">
        もう一度使うには、退会を完了してから登録し直してください。退会前の記録は引き継がれません。
      </p>
      <form action={formAction} className="mt-6 space-y-2">
        {state.formError ? (
          <p className="text-sm text-muted">{state.formError}</p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className={`${blockButtonClass} disabled:opacity-60`}
        >
          退会を完了して登録し直す
        </button>
      </form>
      <form action={signOutEverywhereAction} className="mt-8 text-center">
        <button type="submit" className="text-sm text-muted">
          ログアウト
        </button>
      </form>
    </>
  );
}
