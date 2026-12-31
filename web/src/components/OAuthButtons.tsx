"use client";

import { useState } from "react";
import { blockButtonClass } from "@/components/ui";
import { startOAuthRedirect, type OAuthProvider } from "@/lib/supabase/oauth";
import { OAUTH_FROM_COOKIE, oauthCallbackUrl } from "@/lib/supabase/paths";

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
  disabled?: boolean;
  callbackError?: string;
};

export function OAuthButtons({
  mode,
  next,
  disabled,
  callbackError,
}: OAuthButtonsProps) {
  const [error, setError] = useState(callbackError ?? "");
  const [busy, setBusy] = useState(false);
  const google = mode === "login" ? "Googleでログイン" : "Googleで登録";
  const line = mode === "login" ? "LINEでログイン" : "LINEで登録";

  async function startOAuth(provider: OAuthProvider) {
    setError("");
    setBusy(true);
    document.cookie = `${OAUTH_FROM_COOKIE}=${mode}; Path=/; Max-Age=600; SameSite=Lax`;
    const result = await startOAuthRedirect(
      provider,
      oauthCallbackUrl(window.location.origin, next),
    );
    if (!result.ok) {
      setError(result.message);
    }
    setBusy(false);
  }

  const blocked = disabled || busy;

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={blocked}
        className={`${blockButtonClass} disabled:opacity-60`}
        onClick={() => startOAuth("google")}
      >
        {google}
      </button>
      <button
        type="button"
        disabled={blocked}
        className={`${blockButtonClass} disabled:opacity-60`}
        onClick={() => startOAuth("custom:line")}
      >
        {line}
      </button>
      {error ? <p className="text-sm text-muted">{error}</p> : null}
    </div>
  );
}
