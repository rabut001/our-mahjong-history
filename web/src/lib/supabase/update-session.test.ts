import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateSession } from "@/lib/supabase/update-session";

const COOKIE = `__Host-omh-auth=base64-${Buffer.from(
  JSON.stringify({
    access_token: "token",
    refresh_token: "refresh",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  }),
).toString("base64url")}`;
const ACTION = { "next-action": "id" };

function request(headers: Record<string, string>) {
  return updateSession(
    new NextRequest("https://app.example/profile", { method: "POST", headers }),
  );
}

function authAnswers(answer: () => Response) {
  vi.stubGlobal("fetch", async () => answer());
}

const refuse = (status: number, code: string) => () =>
  Response.json({ code, message: "x" }, { status });
const noAnswer = () => {
  throw new TypeError("fetch failed");
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Auth に確かめられないとき", () => {
  it.each([
    { name: "障害", answer: refuse(503, "unavailable") },
    { name: "応答が無い", answer: noAnswer },
  ])("Server Action は、その中の確認に任せる: $name", async ({ answer }) => {
    authAnswers(answer);
    const response = await request({ ...ACTION, cookie: COOKIE });
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("set-cookie")).toBeNull();

    const page = await request({ cookie: COOKIE });
    expect(page.headers.get("location")).toMatch(/\/login\?next=/);
  });
});

describe("ログインしていないと分かったとき", () => {
  it.each([
    { name: "Cookie が無い", cookie: "" },
    { name: "形が違う", cookie: "__Host-omh-auth=x" },
    { name: "ログアウトした", code: "session_not_found", cookie: COOKIE },
    { name: "署名が違う", code: "bad_jwt", cookie: COOKIE },
  ])("Server Action もログインへ: $name", async ({ code = "x", cookie }) => {
    authAnswers(refuse(403, code));
    const response = await request({ ...ACTION, cookie });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toMatch(/\/login\?next=/);
  });
});
