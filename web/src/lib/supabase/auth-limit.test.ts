import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSupabaseClient } from "@/lib/supabase/client";

const USER = { id: "user" };

/** 返事の中身と、返るまでのミリ秒。無ければ返らない */
type Answer = { after?: number; status?: number; body?: object };
let answers: Record<"user" | "token", Answer>;
let requests: string[];
let written: string[];

function session(expiresIn: number) {
  return {
    access_token: "access",
    refresh_token: "refresh",
    token_type: "bearer",
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  };
}

function client(expiresIn: number) {
  const value = `base64-${Buffer.from(JSON.stringify(session(expiresIn))).toString("base64url")}`;
  return createSupabaseClient({
    getAll: () => [
      { name: "__Host-omh-auth", value },
      { name: "__Host-omh-auth-code-verifier", value: '"verifier"' },
    ],
    set: (name) => written.push(name),
  });
}

/** 終わるまでのミリ秒と、結果。60 秒待っても終わらなければ失敗 */
async function measure<T>(run: () => Promise<T>) {
  const start = Date.now();
  const done = vi.fn((result: T) => ({ ms: Date.now() - start, result }));
  const finished = run().then(done);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done).toHaveBeenCalled();
  return finished;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  requests = [];
  written = [];
  // 打ち切りの合図を見ない fetch。過ぎた後に届く返事も試す
  vi.stubGlobal("fetch", (input: string | URL) => {
    const path = new URL(String(input)).pathname.split("/").at(-1);
    requests.push(path!);
    const { after, status, body } = answers[path as "user" | "token"];
    return new Promise((resolve) => {
      if (after !== undefined) {
        setTimeout(() => resolve(Response.json(body ?? {}, { status })), after);
      }
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Auth の返事を待つのは、やり直しも含めて 10 秒まで", () => {
  const fresh = () => ({ after: 0, body: { ...session(3600), user: USER } });
  it.each([
    { name: "確認の返事が無い", user: {}, token: fresh(), expiresIn: 3600 },
    { name: "確認が遅すぎる", user: { after: 10_001, body: USER } },
    { name: "更新の返事が無い", token: {}, expiresIn: -60 },
    { name: "更新の障害", token: { after: 0, status: 503 }, expiresIn: -60 },
    {
      name: "更新が遅すぎる",
      token: { ...fresh(), after: 10_001 },
      expiresIn: -60,
    },
    {
      name: "更新と確認を合わせて遅すぎる",
      token: { ...fresh(), after: 6000 },
      user: { after: 6000, body: USER },
      expiresIn: -60,
      refreshed: true,
    },
  ])(
    "$name: 確かめられないとし、Cookie は消さない",
    async ({ user = {}, token = {}, expiresIn = 3600, refreshed }) => {
      answers = { user, token };
      const { auth } = client(expiresIn);
      const { ms, result } = await measure(async () => {
        const answer = await auth.getUser();
        requests = [];
        return answer;
      });
      expect(ms).toBe(10_000);
      expect(result.data.user).toBeNull();
      expect(result.error).toMatchObject({ status: 0 });
      // 過ぎた後は、送らず、Cookie も書かない
      expect(requests).toEqual([]);
      expect(written).toEqual(refreshed ? ["__Host-omh-auth"] : []);
    },
  );

  it.each([
    { name: "確認", expiresIn: 3600, expected: [] },
    { name: "更新と確認", expiresIn: -60, expected: ["__Host-omh-auth"] },
  ])(
    "遅くても、その間ならログイン中: $name",
    async ({ expiresIn, expected }) => {
      answers = {
        token: { ...fresh(), after: 4900 },
        user: { after: 4900, body: USER },
      };
      const { ms, result } = await measure(() =>
        client(expiresIn).auth.getUser(),
      );
      expect(ms).toBe(expiresIn > 0 ? 4900 : 9800);
      expect(result).toMatchObject({ data: { user: USER }, error: null });
      expect(written).toEqual(expected);
    },
  );

  it("Google / LINE の引き換え", async () => {
    answers = { user: {}, token: {} };
    const { ms, result } = await measure(() =>
      client(3600).auth.exchangeCodeForSession("code"),
    );
    expect(ms).toBe(10_000);
    expect(result).toMatchObject({
      data: { session: null },
      error: { status: 0 },
    });
  });

  it("データ API の要求の前の更新", async () => {
    answers = { user: {}, token: {} };
    const { ms } = await measure(() => client(-60).auth.getSession());
    expect(ms).toBe(10_000);
  });
});
