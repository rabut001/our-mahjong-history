import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  signOut: vi.fn(),
  profile: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`);
  },
}));
vi.mock("@/lib/data/auth", () => {
  const session = {
    user: { id: "auth-id" },
    supabase: { rpc: mocks.rpc, auth: { signOut: mocks.signOut } },
  };
  return {
    getOwnProfile: mocks.profile,
    requireSession: async () => session,
    requireActiveProfile: async () => session,
  };
});

import {
  finishWithdrawalAction,
  withdrawAccountAction,
} from "@/lib/data/profile-actions";

const run = (action: typeof withdrawAccountAction) =>
  action({}, new FormData());

function expectWithdrawnThenSignedOut() {
  expect(mocks.rpc.mock.calls).toEqual([["withdraw_account"]]);
  expect(mocks.signOut).toHaveBeenCalledTimes(1);
  expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.signOut.mock.invocationCallOrder[0],
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.profile.mockResolvedValue({ data: null, error: null });
});

describe("withdrawAccountAction", () => {
  it("退会してからログアウトし、ログインへ進む", async () => {
    await expect(run(withdrawAccountAction)).rejects.toThrow("redirect:/login");
    expectWithdrawnThenSignedOut();
  });

  it("退会できなければ、ログアウトせずに知らせる", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "x" } });
    await expect(run(withdrawAccountAction)).resolves.toEqual({
      formError: "退会できませんでした。",
    });
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});

describe("finishWithdrawalAction", () => {
  const failed = {
    formError: "退会を完了できませんでした。時間をおいてやり直してください。",
  };

  it("残った Auth を消し、アカウント作成へ進む", async () => {
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/signup",
    );
    expectWithdrawnThenSignedOut();
  });

  // 定期実行が Auth を消すとセッションも消え、データ API はこの応答を返す
  const sessionInvalid = { error: { code: "session_invalid", message: "x" } };

  it("確かめる前に定期実行が先に消していても完了する", async () => {
    mocks.profile.mockResolvedValue({ data: null, ...sessionInvalid });
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/signup",
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it("確かめた後に定期実行が先に消していても完了する", async () => {
    mocks.rpc.mockResolvedValue(sessionInvalid);
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/signup",
    );
    expectWithdrawnThenSignedOut();
  });

  it("利用中の人は退会させない", async () => {
    mocks.profile.mockResolvedValue({ data: { id: "p" }, error: null });
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/communities",
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("利用中かどうか分からなければ何もしない", async () => {
    mocks.profile.mockResolvedValue({ data: null, error: { message: "x" } });
    await expect(run(finishWithdrawalAction)).resolves.toEqual(failed);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("消せなければログアウトせずに知らせる", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "x" } });
    await expect(run(finishWithdrawalAction)).resolves.toEqual(failed);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});
