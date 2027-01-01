"use client";

import { useActionState } from "react";
import { blockButtonClass } from "@/components/ui";
import { startOAuthAction } from "@/lib/data/auth-actions";
import { CONNECTION_FAILED_MESSAGE } from "@/lib/supabase/auth-errors";

export function OrDivider() {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px flex-1 bg-line" />
      <span className="text-sm text-muted">または</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

type OAuthButtonsProps = {
  mode: "login" | "signup";
  next: string;
  callbackError?: string;
};

async function startOAuth(_: string, formData: FormData) {
  try {
    const result = await startOAuthAction(formData);
    if ("message" in result) {
      return result.message;
    }
    window.location.assign(result.url);
    return "";
  } catch {
    return CONNECTION_FAILED_MESSAGE;
  }
}

export function OAuthButtons({ mode, next, callbackError }: OAuthButtonsProps) {
  const [error, submit, pending] = useActionState(
    startOAuth,
    callbackError ?? "",
  );
  const google = mode === "login" ? "Googleでログイン" : "Googleで登録";
  const line = mode === "login" ? "LINEでログイン" : "LINEで登録";

  return (
    <form action={submit} className="space-y-3">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />
      <button
        type="submit"
        name="provider"
        value="google"
        disabled={pending}
        className={`${blockButtonClass} disabled:opacity-60`}
      >
        {google}
      </button>
      <button
        type="submit"
        name="provider"
        value="custom:line"
        disabled={pending}
        className={`${blockButtonClass} disabled:opacity-60`}
      >
        {line}
      </button>
      {error && !pending ? <p className="text-sm text-muted">{error}</p> : null}
    </form>
  );
}
