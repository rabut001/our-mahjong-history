"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { blockButtonClass, outlineBlockButtonClass } from "@/components/ui";
import { signOutOtherDevicesAction } from "@/lib/data/auth-actions";
import { CONNECTION_FAILED_MESSAGE } from "@/lib/supabase/auth-errors";

type State = { done?: boolean; error?: string };

export function SignOutOtherDevices() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onCancel = useCallback(() => setOpen(false), []);
  const [state, submit, pending] = useActionState(async (): Promise<State> => {
    try {
      const error = await signOutOtherDevicesAction();
      if (error) {
        return { error };
      }
      setOpen(false);
      return { done: true };
    } catch (error) {
      // この端末のログインが終わっていれば、ログインへの移動が例外として届く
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
        ほかの端末もログアウト
      </button>
      <p role="status" className="text-sm text-muted">
        {state.done && !open ? (
          <span className="mt-2 block">ほかの端末をログアウトしました。</span>
        ) : null}
      </p>
      <ConfirmDialog
        open={open}
        title="ほかの端末をログアウトしますか？"
        body="ログインしているほかのスマホやPCを、すべてログアウトします。この端末は、ログインしたままです。"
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
