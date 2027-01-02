import type { CookieOptions } from "@supabase/ssr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseClient } from "@/lib/supabase/client";
import { cookieSettings, isOldCookie } from "@/lib/supabase/cookies";

const LOCAL = "http://127.0.0.1:25321";
const CLOUD = "https://db.example";
const YEAR = 365 * 24 * 60 * 60;

/** ブラウザの Cookie と同じように、書かれたものを次の要求に渡す */
function browser(supabaseUrl: string, initial: Record<string, string> = {}) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseUrl);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
  const jar = new Map(Object.entries(initial));
  const written: { name: string; value: string; options: CookieOptions }[] = [];
  return {
    jar,
    written,
    client: (options?: { startsOAuth?: boolean }) =>
      createSupabaseClient(
        {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          set(name, value, cookieOptions) {
            written.push({ name, value, options: cookieOptions });
            if (value) {
              jar.set(name, value);
            } else {
              jar.delete(name);
            }
          },
        },
        options,
      ),
  };
}

function answer(accessToken = "access") {
  const session = {
    access_token: accessToken,
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "user", email: "sato@example.com" },
    provider_token: "provider",
    provider_refresh_token: "provider-refresh",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(session)),
  );
}

function decode(jar: Map<string, string>, name: string) {
  const value =
    jar.get(name) ??
    [0, 1, 2, 3].map((index) => jar.get(`${name}.${index}`) ?? "").join("");
  return JSON.parse(
    Buffer.from(value.replace(/^base64-/, ""), "base64url").toString(),
  );
}

const verify = { email: "sato@example.com", token: "12345678", type: "email" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each([
  { url: CLOUD, name: "__Host-omh-auth", secure: true },
  { url: LOCAL, name: "omh-auth", secure: false },
])("Cookie（$url）", ({ url, name, secure }) => {
  const attributes = { path: "/", httpOnly: true, sameSite: "lax", secure };

  it("始めるときの控えは 10 分で消え、ログインできたら消す", async () => {
    const { jar, written, client } = browser(url);
    await client({ startsOAuth: true }).auth.signInWithOAuth({
      provider: "google",
    });
    expect(written).toEqual([
      {
        name: `${name}-code-verifier`,
        value: expect.any(String),
        options: { ...attributes, maxAge: 600 },
      },
    ]);

    answer();
    const { error } = await client().auth.exchangeCodeForSession("code");
    expect(error).toBeNull();
    expect([...jar.keys()]).toEqual([name]);
    expect(Object.keys(decode(jar, name)).sort()).toEqual([
      "access_token",
      "expires_at",
      "expires_in",
      "refresh_token",
      "token_type",
    ]);
    expect(
      written.slice(1).map(({ name, options }) => [name, options]),
    ).toEqual([
      [`${name}-code-verifier`, { ...attributes, maxAge: 0 }],
      [name, { ...attributes, maxAge: expect.any(Number) }],
    ]);
    expect(written.at(-1)!.options.maxAge).toBeGreaterThan(YEAR);
  });

  it("分かれた Cookie も同じ属性にし、短くなったときと、ログアウトで消す", async () => {
    const { jar, written, client } = browser(url);
    answer("a".repeat(5000));
    await client().auth.verifyOtp(verify as never);
    expect([...jar.keys()]).toEqual([`${name}.0`, `${name}.1`, `${name}.2`]);
    expect(decode(jar, name).access_token).toHaveLength(5000);

    answer("a".repeat(3000));
    await client().auth.verifyOtp(verify as never);
    expect([...jar.keys()]).toEqual([`${name}.0`, `${name}.1`]);

    await client().auth.signOut();
    expect([...jar.keys()]).toEqual([]);
    for (const { options } of written) {
      expect(options).toEqual({ ...attributes, maxAge: options.maxAge });
    }
  });
});

describe("createSupabaseClient", () => {
  it("メールのコードを送るときは、Cookie を書かない", async () => {
    const { written, client } = browser(CLOUD);
    answer();
    const { error } = await client().auth.signInWithOtp({
      email: "sato@example.com",
    });
    expect(error).toBeNull();
    expect(written).toEqual([]);
  });

  it("前の名前と、接頭辞の無い名前の Cookie は読まない", async () => {
    const { jar, client } = browser(CLOUD);
    answer();
    await client().auth.verifyOtp(verify as never);
    const value = jar.get("__Host-omh-auth")!;
    const other = browser(CLOUD, {
      "sb-db-auth-token": value,
      "omh-auth": value,
    });
    const { data } = await other.client().auth.getSession();
    expect(data.session).toBeNull();
    expect(other.written).toEqual([]);
  });
});

describe("ログインの更新を断られたとき", () => {
  const NAME = "__Host-omh-auth";
  const stored = (accessToken: string, secondsLeft: number) =>
    `base64-${Buffer.from(
      JSON.stringify({
        access_token: accessToken,
        refresh_token: "refresh",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
      }),
    ).toString("base64url")}`;
  const busy = { status: 429, code: "over_request_rate_limit" };
  const ended = { status: 400, code: "refresh_token_not_found" };
  const log = (status: number, code: string) => [
    `[failure] POST auth/token(refresh_token) status=${status} code=${code}`,
  ];

  /** 更新には refusal を、ほかには user を返す。送った入口の名前を返す */
  function refuse(
    refusal: { status: number; code: string },
    user = () => Response.json({ id: "user" }),
  ) {
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      const name = new URL(input).pathname.split("/").at(-1)!;
      sent.push(name);
      return name === "token"
        ? Response.json(
            { error_code: refusal.code, msg: "x" },
            { status: refusal.status },
          )
        : user();
    });
    return sent;
  }

  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("混雑なら、やり直さず、ログイン中とせず、Cookie を残す。収まれば、そのまま使える", async () => {
    // 2 つに分かれた Cookie も、どちらも残す
    const value = stored("a".repeat(3000), -60);
    const before = {
      [`${NAME}.0`]: value.slice(0, 3000),
      [`${NAME}.1`]: value.slice(3000),
    };
    const { jar, written, client } = browser(CLOUD, before);

    for (let opened = 0; opened < 2; opened++) {
      const sent = refuse(busy);
      const { data, error } = await client().auth.getUser();
      expect(data.user).toBeNull();
      expect(error).toMatchObject({ status: 429 });
      expect(sent).toEqual(["token"]);
    }
    expect(written).toEqual([]);
    expect(Object.fromEntries(jar)).toEqual(before);
    expect(warn.mock.calls).toEqual([
      log(busy.status, busy.code),
      log(busy.status, busy.code),
    ]);

    answer("new");
    const { data } = await client().auth.getSession();
    expect(data.session?.access_token).toBe("new");
    expect(decode(jar, NAME).access_token).toBe("new");
    expect([...jar.keys()]).toEqual([NAME]);
  });

  it("ほかの理由なら、Cookie を消す", async () => {
    const { jar, client } = browser(CLOUD, { [NAME]: stored("access", -60) });
    const sent = refuse(ended);
    const { data } = await client().auth.getUser();
    expect(data.user).toBeNull();
    expect(sent).toEqual(["token"]);
    expect([...jar.keys()]).toEqual([]);
    expect(warn.mock.calls).toContainEqual(log(ended.status, ended.code));
  });

  it("期限が切れる前なら、混雑でも、今のトークンで使える", async () => {
    const { written, client } = browser(CLOUD, {
      [NAME]: stored("access", 60),
    });
    const sent = refuse(busy);
    const { data } = await client().auth.getUser();
    expect(data.user).toEqual({ id: "user" });
    expect(sent).toEqual(["token", "user"]);
    expect(written).toEqual([]);
  });

  it("混雑の後でも、ログインが終わったと分かれば、Cookie を消す", async () => {
    const { jar, client } = browser(CLOUD, { [NAME]: stored("access", 60) });
    refuse(busy, () =>
      Response.json({ error_code: "session_not_found" }, { status: 403 }),
    );
    const { data } = await client().auth.getUser();
    expect(data.user).toBeNull();
    expect([...jar.keys()]).toEqual([]);
  });

  it("混雑の後でも、同じ処理の中でログインすると、新しい Cookie になる", async () => {
    const { jar, client } = browser(CLOUD, {
      [`${NAME}.0`]: stored("old", -60),
    });
    const supabase = client();
    refuse(busy);
    await supabase.auth.getSession();
    answer("new");
    const { error } = await supabase.auth.verifyOtp(verify as never);
    expect(error).toBeNull();
    expect([...jar.keys()]).toEqual([NAME]);
    expect(decode(jar, NAME).access_token).toBe("new");
  });
});

describe("cookieSettings", () => {
  it.each(["https://db.example", "HTTPS://db.example", "ws://db.example"])(
    "http の Supabase でなければ、必ず Secure と __Host- を付ける: %s",
    (url) => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
      const { sessionName, oauthFromName, options } = cookieSettings();
      expect(sessionName).toMatch(/^__Host-/);
      expect(oauthFromName).toMatch(/^__Host-/);
      expect(options.secure).toBe(true);
    },
  );
});

describe("isOldCookie", () => {
  it.each([
    "sb-abc123-auth-token",
    "sb-abc123-auth-token.0",
    "sb-abc123-auth-token-code-verifier",
    "sb-abc123-auth-token-flow-0123456789abcdef-code-verifier",
    "sb-abc123-auth-token-flows-code-verifier",
    "omh_oauth_from",
  ])("消す: %s", (name) => {
    expect(isOldCookie(name)).toBe(true);
  });

  it.each([
    "__Host-omh-auth",
    "omh-auth.0",
    "omh-auth-code-verifier",
    "omh-oauth-from",
    "sb-abc123-auth-tokens",
    "other",
  ])("消さない: %s", (name) => {
    expect(isOldCookie(name)).toBe(false);
  });
});
