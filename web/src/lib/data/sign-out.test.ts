import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ jar: new Map<string, string>() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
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

import { GET } from "@/app/auth/callback/route";
import {
  signOutAllDevicesAction,
  signOutEverywhereAction,
  signOutToLoginAction,
  verifyLoginCodeAction,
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

  const hang = () => new Promise<Response>(() => {});
  const outage = refuse(503, "unavailable");
  it.each([
    { name: "更新の障害", at: "token", answer: outage, ms: 5000, requests: 5 },
    { name: "更新の返事が無い", at: "token", answer: hang, ms: 5000 },
    { name: "ログアウトの返事が無い", at: "logout", answer: hang, ms: 5000 },
    {
      name: "更新できない",
      at: "token",
      answer: refuse(400, "refresh_token_not_found"),
      ms: 0,
    },
    {
      name: "混雑で更新できない",
      at: "token",
      answer: refuse(429, "over_request_rate_limit"),
      ms: 0,
    },
  ])(
    "やり直しも含めて 5 秒までに、Cookie を消す: $name",
    async ({ at, answer, ms, requests = 1 }) => {
      vi.useFakeTimers();
      const answered = vi.fn(answer);
      answers[`/auth/v1/${at}`] = answered;
      for (const run of [signOutToLoginAction, signOutEverywhereAction]) {
        answered.mockClear();
        logIn("this", at === "token" ? -60 : 3600);
        const done = vi.fn();
        const result = run().catch(done);
        if (ms) {
          await vi.advanceTimersByTimeAsync(ms - 1);
          expect(done).not.toHaveBeenCalled();
        }
        await vi.advanceTimersByTimeAsync(1);
        expect(done).toHaveBeenCalledWith(new Error("redirect:/login"));
        await result;
        expect([...mocks.jar.keys()]).toEqual(["other"]);

        // 終わった後は、Auth に送らず、Cookie も書かない
        await vi.advanceTimersByTimeAsync(60_000);
        expect(answered).toHaveBeenCalledTimes(requests);
        expect([...mocks.jar.keys()]).toEqual(["other"]);
      }
    },
  );
});

describe("すべての端末からログアウト", () => {
  beforeEach(() => logIn("this"));

  it("この端末も含めて終え、ログインへ進む", async () => {
    await expect(signOutAllDevicesAction()).rejects.toThrow("redirect:/login");
    expect(logouts).toEqual(["global Bearer this"]);
    expect([...mocks.jar.keys()]).toEqual(["other"]);
  });

  it.each([
    { name: "障害", answer: refuse(503, "unavailable") },
    { name: "断られた", answer: refuse(403, "session_not_found") },
  ])("できなければ知らせ、Cookie は残す: $name", async ({ answer }) => {
    answers["/auth/v1/logout"] = answer;
    await expect(signOutAllDevicesAction()).resolves.toBe(
      "ログアウトできませんでした。時間をおいて、もう一度試してください。",
    );
    expect([...mocks.jar.keys()]).toContain(`${SESSION}.0`);
  });
});

describe("ログインし直したとき", () => {
  const withCode = () => {
    const formData = new FormData();
    formData.set("email", "sato@example.com");
    formData.set("code", "12345678");
    return verifyLoginCodeAction(formData);
  };
  const withGoogle = async () => {
    const response = await GET(
      new Request("https://app.example/auth/callback?code=x"),
    );
    throw new Error(`redirect:${response.headers.get("location")}`);
  };
  const currentToken = () => {
    const value = [...mocks.jar]
      .filter(([name]) => /^__Host-omh-auth(\.\d)?$/.test(name))
      .map(([, value]) => value)
      .join("");
    return JSON.parse(
      Buffer.from(value.replace("base64-", ""), "base64url").toString(),
    ).access_token;
  };
  /** 新しいログインができた時点で、終わらせたもの */
  let endedBefore: string[] | undefined;

  beforeEach(() => {
    endedBefore = undefined;
    const newLogin = () => {
      endedBefore = [...logouts];
      return Response.json(session("new"));
    };
    answers["/auth/v1/verify"] = newLogin;
    answers["/auth/v1/token"] = newLogin;
    logIn("old");
    mocks.jar.set(`${SESSION}-code-verifier`, JSON.stringify("verifier"));
    // ログイン中だと確かめられなければ、コードでもログインし直せる
    answers["/auth/v1/user"] = refuse(503, "unavailable");
  });

  const ways = [
    { name: "メールのコード", run: withCode },
    { name: "Google / LINE", run: withGoogle },
  ];

  it.each(ways)(
    "$name: 新しいログインの後に、このブラウザの前のものだけを終える",
    async ({ run }) => {
      await expect(run()).rejects.toThrow("redirect:");
      expect(endedBefore).toEqual([]);
      expect(logouts).toEqual(["local Bearer old"]);
      expect(currentToken()).toBe("new");
    },
  );

  it.each(ways)(
    "$name: 前のものを終えられなくても、ログインは続ける",
    async ({ run }) => {
      answers["/auth/v1/logout"] = refuse(503, "unavailable");
      await expect(run()).rejects.toThrow("/communities");
      expect(currentToken()).toBe("new");
      expect(vi.mocked(console.error).mock.calls).toContainEqual([
        "[failure] POST auth/logout status=503 code=unavailable",
      ]);
    },
  );

  it.each(ways)(
    "$name: ログインできなければ、前のものは終えない",
    async ({ run }) => {
      answers["/auth/v1/verify"] = refuse(403, "otp_expired");
      answers["/auth/v1/token"] = refuse(400, "bad_code_verifier");
      await run().catch(() => {});
      expect(logouts).toEqual([]);
      expect(currentToken()).toBe("old");
    },
  );

  it.each(ways)("$name: 前のものが無ければ、何も終えない", async ({ run }) => {
    for (const name of [...mocks.jar.keys()]) {
      if (name.startsWith(`${SESSION}.`)) {
        mocks.jar.delete(name);
      }
    }
    await expect(run()).rejects.toThrow("redirect:");
    expect(logouts).toEqual([]);
    expect(currentToken()).toBe("new");
  });
});
