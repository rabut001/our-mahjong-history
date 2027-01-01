import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ jar: new Map<string, string>() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.jar.get(name);
      return value === undefined ? undefined : { name, value };
    },
    getAll: () => [...mocks.jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) =>
      value ? mocks.jar.set(name, value) : mocks.jar.delete(name),
    delete: ({ name }: { name: string }) => mocks.jar.delete(name),
  }),
}));

import {
  signOutEverywhereAction,
  signOutOtherDevicesAction,
  signOutToLoginAction,
} from "@/lib/data/auth-actions";
import {
  finishWithdrawalAction,
  withdrawAccountAction,
} from "@/lib/data/profile-actions";

const SESSION = "__Host-omh-auth";

/** ログインの Cookie。トークンが長いときと同じに、2 つに分ける */
function logIn(accessToken: string, expiresIn = 3600) {
  const value = `base64-${Buffer.from(JSON.stringify(session(accessToken, expiresIn))).toString("base64url")}`;
  mocks.jar.clear();
  mocks.jar.set(`${SESSION}.0`, value.slice(0, 100));
  mocks.jar.set(`${SESSION}.1`, value.slice(100));
  mocks.jar.set("other", "x");
}

function session(accessToken: string, expiresIn = 3600) {
  return {
    access_token: accessToken,
    refresh_token: `${accessToken}-refresh`,
    token_type: "bearer",
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    user: { id: "user" },
  };
}

type Answer = () => Response | Promise<Response>;
const profile = { id: "p", display_name: "山田", comment: null };
let answers: Record<string, Answer>;
/** Auth に送った、範囲とトークン */
let logouts: string[];

const refuse = (status: number, code: string) => () =>
  Response.json({ code, message: "x" }, { status });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  logouts = [];
  answers = {
    "/auth/v1/user": () => Response.json({ id: "user" }),
    "/auth/v1/logout": () => new Response(null, { status: 204 }),
    "/rest/v1/rpc/get_own_profile": () => Response.json([profile]),
    "/rest/v1/rpc/withdraw_account": () => new Response(null, { status: 204 }),
  };
  vi.stubGlobal("fetch", async (input: string | URL, init: RequestInit) => {
    const { pathname, searchParams } = new URL(String(input));
    if (pathname === "/auth/v1/logout") {
      const token = new Headers(init.headers).get("authorization");
      logouts.push(`${searchParams.get("scope")} ${token}`);
    }
    return answers[pathname]();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ログアウトの範囲", () => {
  it.each([
    {
      name: "ログアウト",
      scope: "local",
      to: "/login",
      run: signOutToLoginAction,
    },
    {
      name: "退会が終わっていない人のログアウト",
      scope: "global",
      to: "/login",
      run: signOutEverywhereAction,
    },
    {
      name: "退会",
      scope: "global",
      to: "/login",
      run: () => withdrawAccountAction({}, new FormData()),
    },
    {
      name: "退会の続き",
      scope: "global",
      to: "/signup",
      run: () => finishWithdrawalAction({}, new FormData()),
      withdrawn: true,
    },
  ])("$name は $scope", async ({ scope, to, run, withdrawn }) => {
    if (withdrawn) {
      answers["/rest/v1/rpc/get_own_profile"] = () => Response.json([]);
    }
    answers["/rest/v1/rpc/withdraw_account"] = () => {
      answers["/auth/v1/logout"] = refuse(403, "user_not_found");
      return new Response(null, { status: 204 });
    };
    logIn("this");
    await expect(run()).rejects.toThrow(`redirect:${to}`);
    expect(logouts).toEqual([`${scope} Bearer this`]);
    expect([...mocks.jar.keys()]).toEqual(["other"]);
  });
});

describe("Auth への要求が失敗したとき", () => {
  const noAnswer = async () => {
    throw new TypeError("fetch failed");
  };
  it.each([
    { name: "障害", answer: refuse(503, "unavailable"), log: "status=503" },
    { name: "応答が無い", answer: noAnswer, log: "status=0" },
    { name: "送りすぎ", answer: refuse(429, "x"), log: "status=429" },
  ])("Cookie を消し、ログに残す: $name", async ({ answer, log }) => {
    answers["/auth/v1/logout"] = answer;
    for (const run of [signOutToLoginAction, signOutEverywhereAction]) {
      logIn("this");
      await expect(run()).rejects.toThrow("redirect:/login");
      expect([...mocks.jar.keys()]).toEqual(["other"]);
    }
    const lines = [
      ...vi.mocked(console.warn).mock.calls,
      ...vi.mocked(console.error).mock.calls,
    ].flat();
    expect(
      lines.filter((line) =>
        String(line).startsWith(`[failure] POST auth/logout ${log}`),
      ),
    ).toHaveLength(2);
  });

  it.each([
    { name: "障害", answer: refuse(503, "unavailable") },
    { name: "もう使えない", answer: refuse(400, "refresh_token_not_found") },
  ])("トークンを更新できなくても、Cookie を消す: $name", async ({ answer }) => {
    vi.useFakeTimers();
    answers["/auth/v1/token"] = answer;
    for (const run of [signOutToLoginAction, signOutEverywhereAction]) {
      logIn("this", -60);
      const done = expect(run()).rejects.toThrow("redirect:/login");
      // 障害のとき、部品は 30 秒まで更新をやり直す
      await vi.advanceTimersByTimeAsync(30_000);
      await done;
      expect(logouts).toEqual([]);
      expect([...mocks.jar.keys()]).toEqual(["other"]);
    }
  });
});

describe("ほかの端末もログアウト", () => {
  beforeEach(() => logIn("this"));

  it("この端末は、ログインしたまま", async () => {
    await expect(signOutOtherDevicesAction()).resolves.toBe("");
    expect(logouts).toEqual(["others Bearer this"]);
    expect([...mocks.jar.keys()]).toContain(`${SESSION}.0`);
  });

  it.each([
    { name: "障害", answer: refuse(503, "unavailable") },
    { name: "断られた", answer: refuse(403, "session_not_found") },
  ])("できなければ知らせ、Cookie は残す: $name", async ({ answer }) => {
    answers["/auth/v1/logout"] = answer;
    await expect(signOutOtherDevicesAction()).resolves.toBe(
      "ログアウトできませんでした。時間をおいて、もう一度試してください。",
    );
    expect([...mocks.jar.keys()]).toContain(`${SESSION}.0`);
  });
});
