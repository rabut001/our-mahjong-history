import { beforeEach, describe, expect, it, vi } from "vitest";
import { startOAuthAction } from "@/lib/data/auth-actions";

const mocks = vi.hoisted(() => ({ origin: null as string | null }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
  headers: async () =>
    new Headers(mocks.origin === null ? {} : { origin: mocks.origin }),
}));

function form(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

describe("startOAuthAction", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
    mocks.origin = "https://app.example";
  });

  it.each([
    { next: "/join?code=ABC", expected: "/join?code=ABC" },
    { next: "https://other.example/", expected: null },
  ])("戻り先はアプリの中だけ: $next", async ({ next, expected }) => {
    const result = await startOAuthAction(form({ provider: "google", next }));
    const url = new URL("url" in result ? result.url : "");
    expect(url.origin + url.pathname).toBe(
      "https://db.example/auth/v1/authorize",
    );
    const redirectTo = new URL(url.searchParams.get("redirect_to")!);
    expect(redirectTo.origin + redirectTo.pathname).toBe(
      "https://app.example/auth/callback",
    );
    expect(redirectTo.searchParams.get("next")).toBe(expected);
  });

  it.each([null, "null", ""])(
    "送信元が分からなければ始めない: %j",
    async (origin) => {
      mocks.origin = origin;
      expect(await startOAuthAction(form({ provider: "google" }))).toEqual({
        message: "この方法ではログインできませんでした。",
      });
    },
  );

  it.each(["", "github", "custom:other"])(
    "使わないサービスは始めない: %j",
    async (provider) => {
      expect(
        await startOAuthAction(form({ provider, mode: "signup" })),
      ).toEqual({ message: "この方法では登録できませんでした。" });
    },
  );
});
