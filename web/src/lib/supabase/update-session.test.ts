import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETURN_PATH_HEADER } from "@/lib/supabase/paths";
import { updateSession } from "@/lib/supabase/update-session";

const cookieExpiringIn = (seconds: number) =>
  `__Host-omh-auth=base64-${Buffer.from(
    JSON.stringify({
      access_token: "token",
      refresh_token: "refresh",
      expires_at: Math.floor(Date.now() / 1000) + seconds,
    }),
  ).toString("base64url")}`;
const COOKIE = cookieExpiringIn(3600);
const ACTION = { "next-action": "id" };

function request(headers: Record<string, string>) {
  return updateSession(
    new NextRequest("https://app.example/profile?from=x", {
      method: "POST",
      headers,
    }),
  );
}

function authAnswers(answer: () => Response) {
  vi.stubGlobal("fetch", async () => answer());
}

const refuse = (status: number, code: string) => () =>
  Response.json({ error_code: code, msg: "x" }, { status });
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

describe("Server Action", () => {
  it.each([
    { name: "ふつう", cookie: COOKIE },
    { name: "期限切れ", cookie: cookieExpiringIn(-3600) },
    { name: "分かれている", cookie: "__Host-omh-auth.0=x" },
  ])(
    "ログインの Cookie があれば、Auth に聞かずに通す: $name",
    async (given) => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const response = await request({
        ...ACTION,
        cookie: given.cookie,
        [RETURN_PATH_HEADER]: "/other",
      });
      // 部品が裏で始める更新は、応答より後に出ることがある
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("set-cookie")).toBeNull();
      // Next.js は、その中に渡すヘッダーを、この名前で返させる
      expect(
        response.headers.get(`x-middleware-request-${RETURN_PATH_HEADER}`),
      ).toBe("/profile?from=x");
    },
  );

  it.each([
    { name: "Cookie が無い", cookie: "" },
    { name: "ほかの Cookie だけ", cookie: "other=x; omh-auth=x" },
    { name: "中身が空", cookie: "__Host-omh-auth=" },
    { name: "ログインの途中", cookie: "__Host-omh-auth-code-verifier=x" },
  ])("ログインの Cookie が無ければ断る: $name", async (given) => {
    const response = await request({ ...ACTION, cookie: given.cookie });
    expect(response.status).toBe(401);
    expect(response.headers.get("x-middleware-next")).toBeNull();
    expect(response.headers.get("x-action-redirect")).toBe(
      "/login?next=%2Fprofile%3Ffrom%3Dx",
    );
  });
});

it("画面の要求に付いた戻り先のヘッダーは、中へ渡さない", async () => {
  authAnswers(() => Response.json({ id: "user" }));
  const response = await request({
    cookie: COOKIE,
    [RETURN_PATH_HEADER]: "/other",
  });
  expect(response.headers.get("x-middleware-next")).toBe("1");
  // Next.js は、この一覧に無いヘッダーを、中へ渡す前に消す
  const passed = response.headers.get("x-middleware-override-headers");
  expect(passed?.split(",")).toContain("cookie");
  expect(passed?.split(",")).not.toContain(RETURN_PATH_HEADER);
});

describe("画面は、ログイン中だと確かめられなければログインへ", () => {
  it.each([
    { name: "障害", answer: refuse(503, "unavailable"), keeps: true },
    { name: "応答が無い", answer: noAnswer, keeps: true },
    { name: "ログアウトした", answer: refuse(403, "session_not_found") },
    { name: "署名が違う", answer: refuse(403, "bad_jwt"), keeps: true },
    { name: "Cookie が無い", answer: noAnswer, cookie: "", keeps: true },
    {
      name: "混雑で更新を断られた",
      answer: refuse(429, "over_request_rate_limit"),
      cookie: cookieExpiringIn(-3600),
      keeps: true,
    },
    {
      name: "更新を断られた",
      answer: refuse(400, "refresh_token_not_found"),
      cookie: cookieExpiringIn(-3600),
    },
  ])("$name", async ({ answer, cookie = COOKIE, keeps = false }) => {
    authAnswers(answer);
    const response = await request({ cookie });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://app.example/login?next=%2Fprofile%3Ffrom%3Dx",
    );
    expect(response.headers.get("set-cookie") === null).toBe(keeps);
  });
});
