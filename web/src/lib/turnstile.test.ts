import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

type Options = Record<string, (value?: string) => unknown>;
type Script = { src: string; onload(): void; onerror(): void; remove(): void };

const container = {} as HTMLElement;

// 部品を読み込み、画面に置いたところから始める。script の読み込みは、テストが進める
async function setup() {
  vi.resetModules();
  const scripts: Script[] = [];
  const widgets: Options[] = [];
  const removed: string[] = [];
  const api = {
    render: vi.fn((_: HTMLElement, options: Options) => {
      widgets.push(options);
      return `widget-${widgets.length}`;
    }),
    remove: (id: string) => removed.push(id),
  };
  const fakeWindow: { turnstile?: typeof api } = {};
  vi.stubGlobal("window", fakeWindow);
  vi.stubGlobal("document", {
    createElement: () => ({ remove: vi.fn() }),
    head: { append: (script: Script) => scripts.push(script) },
  });

  const { createTurnstile } = await import("./turnstile");
  const turnstile = createTurnstile("site-key");
  const detach = turnstile.attach(container);
  const onSettled = vi.fn();
  return {
    api,
    scripts,
    widgets,
    removed,
    turnstile,
    detach,
    onSettled,
    request: () => turnstile.request(onSettled),
    async loaded() {
      fakeWindow.turnstile = api;
      scripts.at(-1)!.onload();
      await flush();
    },
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("createTurnstile", () => {
  test("gets a new token for every request", async () => {
    const t = await setup();
    expect(t.scripts).toHaveLength(1);

    const first = t.request();
    await t.loaded();
    t.widgets[0].callback("token-1");
    expect(await first).toEqual({ token: "token-1" });

    const second = t.request();
    await flush();
    t.widgets[1].callback("token-2");
    expect(await second).toEqual({ token: "token-2" });

    expect(t.scripts).toHaveLength(1);
    expect(t.removed).toEqual(["widget-1", "widget-2"]);
    expect(t.onSettled).not.toHaveBeenCalled();
  });

  test.each(["error-callback", "unsupported-callback"])(
    "fails on %s, and the next request starts over",
    async (name) => {
      const t = await setup();
      const first = t.request();
      await t.loaded();
      t.widgets[0][name]("300010");
      expect(await first).toBe("failed");
      expect(t.removed).toEqual(["widget-1"]);

      const second = t.request();
      await flush();
      t.widgets[1].callback("token");
      expect(await second).toEqual({ token: "token" });
    },
  );

  test("loads the script again after it could not be loaded", async () => {
    const t = await setup();
    t.scripts[0].onerror();
    await flush();

    const first = t.request();
    expect(t.scripts).toHaveLength(2);
    t.scripts[1].onerror();
    expect(await first).toBe("failed");

    const second = t.request();
    expect(t.scripts).toHaveLength(3);
    await t.loaded();
    t.widgets[0].callback("token");
    expect(await second).toEqual({ token: "token" });
  });

  test("fails when the widget cannot be placed", async () => {
    const t = await setup();
    t.api.render.mockImplementationOnce(() => {
      throw new Error("invalid sitekey");
    });
    const result = t.request();
    await t.loaded();
    expect(await result).toBe("failed");
  });

  test("does not wait forever for the script or the check", async () => {
    const t = await setup();
    const noScript = t.request();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await noScript).toBe("failed");
    // 遅れて読み込めても、やめた確認は始めない
    await t.loaded();
    expect(t.widgets).toHaveLength(0);

    const noAnswer = t.request();
    await flush();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await noAnswer).toBe("failed");
    expect(t.removed).toEqual(["widget-1"]);
  });

  test.each([
    ["callback", "token", { token: "token" }],
    ["error-callback", "300010", "failed"],
  ])(
    "lets the person take time, then reports %s",
    async (name, value, outcome) => {
      const t = await setup();
      const first = t.request();
      await t.loaded();
      t.widgets[0]["before-interactive-callback"]();
      expect(await first).toBe("interactive");

      await vi.advanceTimersByTimeAsync(60_000);
      expect(t.removed).toEqual([]);
      expect(await t.request()).toBe("interactive");
      expect(t.onSettled).not.toHaveBeenCalled();

      t.widgets[0][name](value);
      expect(t.onSettled).toHaveBeenCalledTimes(1);
      expect(await t.request()).toEqual(outcome);
      expect(t.widgets).toHaveLength(1);
      expect(t.removed).toEqual(["widget-1"]);
    },
  );

  test.each(["cancel", "detach"] as const)("stops on %s", async (how) => {
    const t = await setup();
    const result = t.request();
    await t.loaded();
    t.widgets[0]["before-interactive-callback"]();
    await result;

    if (how === "cancel") {
      t.turnstile.cancel();
    } else {
      t.detach();
    }
    expect(t.removed).toEqual(["widget-1"]);
    t.widgets[0].callback("late");
    expect(t.onSettled).not.toHaveBeenCalled();
  });
});
