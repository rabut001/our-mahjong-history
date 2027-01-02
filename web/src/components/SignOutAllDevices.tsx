"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { blockButtonClass, outlineBlockButtonClass } from "@/components/ui";
import { signOutAllDevicesAction } from "@/lib/data/auth-actions";
import { CONNECTION_FAILED_MESSAGE } from "@/lib/supabase/auth-errors";

type State = { error?: string };

export function SignOutAllDevices() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onCancel = useCallback(() => setOpen(false), []);
  const [state, submit, pending] = useActionState(async (): Promise<State> => {
    try {
      return { error: await signOutAllDevicesAction() };
    } catch (error) {
      // できたときと、この端末のログインが終わっていたときは、ログインへの移動が例外として届く
      unstable_rethrow(error);
      return { error: CONNECTION_FAILED_MESSAGE };
    }
  }, {});

  return (
    <div className="mt-6 text-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-muted"
      >
        すべての端末からログアウト
      </button>
      <ConfirmDialog
        open={open}
        title="すべての端末からログアウトしますか？"
        body="この端末も含めて、ログインしているスマホやPCを、すべてログアウトします。"
        onCancel={onCancel}
        triggerRef={triggerRef}
      >
        <form action={submit} className="space-y-2">
          {state.error ? (
            <p className="text-sm text-muted">{state.error}</p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className={`${blockButtonClass} disabled:opacity-60`}
          >
            ログアウトする
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={outlineBlockButtonClass}
          >
            キャンセル
          </button>
        </form>
      </ConfirmDialog>
    </div>
  );
}
