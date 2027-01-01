import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logFailure, serverFetch } from "@/lib/supabase/server-fetch";

const BASE = "https://db.example";
const SECRET = "sato@example.com";

const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
const error = vi.spyOn(console, "error").mockImplementation(() => {});
const realFetch = fetch;
const fetchMock = vi.fn<typeof fetch>();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("serverFetch", () => {
  it("成功した要求は残さない", async () => {
    fetchMock.mockResolvedValue(json(200, []));
    await serverFetch(`${BASE}/rest/v1/matches`);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("ログアウトだけは、返事を待つ長さに限りがある", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(json(200, {}));
    await serverFetch(`${BASE}/auth/v1/user`);
    expect(timeout).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async (_, init) => {
      init!.signal!.throwIfAborted();
      return json(200, {});
    });
    timeout.mockReturnValue(
      AbortSignal.abort(new DOMException("", "TimeoutError")),
    );
    await expect(
      serverFetch(`${BASE}/auth/v1/logout?scope=local`, { method: "POST" }),
    ).rejects.toThrow();
    expect(timeout.mock.calls).toEqual([[5000]]);
    expect(error.mock.calls).toEqual([
      ["[failure] POST auth/logout status=0 code=TimeoutError"],
    ]);
    timeout.mockRestore();
  });

  it("処理の名前、状態、コードだけを残し、応答はそのまま返す", async () => {
    const body = {
      code: "42501",
      message: SECRET,
      details: SECRET,
      hint: SECRET,
    };
    fetchMock.mockResolvedValue(json(403, body));
    const response = await serverFetch(
      new URL(`${BASE}/rest/v1/profiles?display_name=eq.${SECRET}`),
      { method: "PATCH", body: SECRET, headers: { authorization: SECRET } },
    );
    expect(error.mock.calls).toEqual([
      ["[failure] PATCH rest/profiles status=403 code=42501"],
    ]);
    expect(warn).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual(body);
  });

  it.each(["OM001", "P0001", "P0002", "23505", "23503", "session_invalid"])(
    "想定どおりの拒否（%s）は warn にする",
    async (code) => {
      fetchMock.mockResolvedValue(json(400, { code }));
      await serverFetch(`${BASE}/rest/v1/rpc/x`, { method: "POST" });
      expect(warn.mock.calls).toEqual([
        [`[failure] POST rest/rpc/x status=400 code=${code}`],
      ]);
      expect(error).not.toHaveBeenCalled();
    },
  );

  it("Auth が断ったものは warn、Auth の障害と鍵の誤りは error にする", async () => {
    const url = `${BASE}/auth/v1/token?grant_type=password`;
    for (const response of [
      json(400, { code: 400, error_code: "invalid_credentials", msg: SECRET }),
      json(401, { message: "Invalid API key" }),
      new Response("<html>", { status: 502 }),
    ]) {
      fetchMock.mockResolvedValueOnce(response);
      await serverFetch(url, { method: "POST" });
    }
    const name = "[failure] POST auth/token(password)";
    expect(warn.mock.calls).toEqual([
      [`${name} status=400 code=invalid_credentials`],
    ]);
    expect(error.mock.calls).toEqual([
      [`${name} status=401 code=unknown`],
      [`${name} status=502 code=unknown`],
    ]);
  });

  it("つながらないときも残し、例外はそのまま投げる", async () => {
    const failure = new TypeError(SECRET, { cause: { code: "ECONNREFUSED" } });
    fetchMock.mockRejectedValue(failure);
    await expect(serverFetch(`${BASE}/auth/v1/user`)).rejects.toBe(failure);
    expect(error.mock.calls).toEqual([
      ["[failure] GET auth/user status=0 code=ECONNREFUSED"],
    ]);
  });

  it("Google / LINE のトークンは渡さない", async () => {
    const session = { access_token: "a", refresh_token: "r" };
    fetchMock.mockResolvedValue(
      json(200, {
        ...session,
        provider_token: SECRET,
        provider_refresh_token: SECRET,
      }),
    );
    const response = await serverFetch(
      `${BASE}/auth/v1/token?grant_type=pkce`,
      { method: "POST" },
    );
    await expect(response.json()).resolves.toEqual(session);
  });

  it("別の場所への転送は追わず、失敗として残す", async () => {
    const paths: (string | undefined)[] = [];
    const server = createServer((request, response) => {
      paths.push(request.url);
      response.writeHead(307, { location: "/moved" }).end();
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    fetchMock.mockImplementation(realFetch);
    const { port } = server.address() as AddressInfo;
    try {
      await expect(
        serverFetch(`http://127.0.0.1:${port}/rest/v1/matches`),
      ).rejects.toThrow(TypeError);
    } finally {
      server.close();
    }
    expect(paths).toEqual(["/rest/v1/matches"]);
    expect(error.mock.calls).toEqual([
      ["[failure] GET rest/matches status=0 code=TypeError"],
    ]);
  });
});

describe("logFailure", () => {
  it.each([SECRET, "名前", "a\nb", "a b", "", "x".repeat(65), 400, null])(
    "決まった形でないコード（%j）は出さない",
    (code) => {
      logFailure("GET auth/callback", 0, code, false);
      expect(error.mock.calls).toEqual([
        ["[failure] GET auth/callback status=0 code=unknown"],
      ]);
    },
  );
});
