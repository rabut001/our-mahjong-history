import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  headers: new Headers(),
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => mocks.headers }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
const supabase = {
  auth: { getUser: mocks.getUser },
  rpc: () => ({ maybeSingle: mocks.maybeSingle }),
  from: () => ({
    select: () => ({ order: async () => ({ data: [], error: null }) }),
  }),
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => supabase,
}));
vi.mock("@/components/DisplayNameForm", () => ({ DisplayNameForm: "form" }));
vi.mock("@/lib/data/profile-actions", () => ({
  decideDisplayNameAction: vi.fn(),
}));

import DisplayNamePage from "@/app/display-name/page";
import {
  pathAfterLogin,
  requireActiveProfile,
  requireSession,
} from "@/lib/data/auth";
import { getHomePageData } from "@/lib/data/home";
import { RETURN_PATH_HEADER } from "@/lib/supabase/paths";

const row = { id: "p", display_name: "山田", comment: null, avatar_url: null };
const decided = { ...row, display_name_decided_at: "2027-01-02T00:00:00Z" };
const undecided = { ...row, display_name_decided_at: null };
const openDisplayName = (next?: string | string[]) =>
  DisplayNamePage({ searchParams: Promise.resolve({ next }) });
const givenProfile = (data: object | null) =>
  mocks.maybeSingle.mockResolvedValue({ data, error: null });

beforeEach(() => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "auth-id" } } });
});

describe("ログインが終わった人", () => {
  it.each([
    { from: "/join?code=ABC", to: "/login?next=%2Fjoin%3Fcode%3DABC" },
    { from: "/communities", to: "/login" },
    { from: null, to: "/login" },
    { from: "//other.test", to: "/login" },
  ])("戻り先を付けて、ログインへ: $from", async ({ from, to }) => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    mocks.headers = new Headers(from ? { [RETURN_PATH_HEADER]: from } : {});
    for (const check of [requireSession, requireActiveProfile]) {
      await expect(check()).rejects.toThrow(
        expect.objectContaining({ message: `redirect:${to}` }),
      );
    }
  });
});

describe("表示名を決めていない人", () => {
  beforeEach(() => givenProfile(undecided));

  it("どの画面と Server Action からも、決める画面へ進む", async () => {
    await expect(requireActiveProfile()).rejects.toThrow(
      "redirect:/display-name",
    );
    await expect(getHomePageData()).rejects.toThrow("redirect:/display-name");
  });

  it("ログインの直後は、戻り先を持って進む", async () => {
    await expect(
      pathAfterLogin(supabase as never, "/join?code=ABC"),
    ).resolves.toBe("/display-name?next=%2Fjoin%3Fcode%3DABC");
    await expect(
      pathAfterLogin(supabase as never, "/communities"),
    ).resolves.toBe("/display-name");
  });

  it("決める画面が開く", async () => {
    const page = await openDisplayName("/join?code=ABC");
    expect(page.props.next).toBe("/join?code=ABC");
  });
});

describe("表示名を決めた人", () => {
  beforeEach(() => givenProfile(decided));

  it("そのまま進む", async () => {
    await expect(requireActiveProfile()).resolves.toMatchObject({
      profile: { id: "p", displayName: "山田" },
    });
    await expect(getHomePageData()).resolves.toMatchObject({
      profile: { id: "p" },
    });
    await expect(pathAfterLogin(supabase as never, "/join")).resolves.toBe(
      "/join",
    );
  });

  it.each([
    ["/join?code=ABC", "/join?code=ABC"],
    [undefined, "/communities"],
    ["//other.test", "/communities"],
    [["/profile", "/join"], "/communities"],
  ])("決める画面を開くと %j から %s へ", async (next, path) => {
    await expect(openDisplayName(next)).rejects.toThrow(`redirect:${path}`);
  });

  it("印の列が無い DB でも、決めた人と扱う", async () => {
    givenProfile(row);
    await expect(requireActiveProfile()).resolves.toBeTruthy();
    await expect(openDisplayName()).rejects.toThrow("redirect:/communities");
  });
});

describe("退会が終わっていない人", () => {
  beforeEach(() => givenProfile(null));

  it("決める画面を開くと、案内の出るトップへ進み、そこで止まる", async () => {
    await expect(openDisplayName("/join")).rejects.toThrow(
      "redirect:/communities",
    );
    await expect(getHomePageData()).resolves.toMatchObject({ profile: null });
  });
});
