import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  deleteUser: vi.fn(),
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
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));
vi.mock("@/lib/data/auth", () => {
  const session = {
    user: { id: "auth-id", email: "secret@example.test" },
    supabase: {
      rpc: mocks.rpc,
      auth: { signOut: mocks.signOut },
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: mocks.profile }) }),
      }),
    },
  };
  return {
    requireSession: async () => session,
    requireActiveProfile: async () => session,
  };
});

import {
  finishWithdrawalAction,
  withdrawAccountAction,
} from "@/lib/data/profile-actions";

const log = vi.spyOn(console, "error").mockImplementation(() => {});
const run = (action: typeof withdrawAccountAction) =>
  action({}, new FormData());
const authError = {
  code: "bad_jwt",
  status: 403,
  message: "secret@example.test",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createAdminClient.mockReturnValue({
    auth: { admin: { deleteUser: mocks.deleteUser } },
  });
  mocks.deleteUser.mockResolvedValue({ error: null });
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.profile.mockResolvedValue({ data: null, error: null });
});

describe("withdrawAccountAction", () => {
  it("墓石にしてから Auth を消し、ログインへ進む", async () => {
    await expect(run(withdrawAccountAction)).rejects.toThrow("redirect:/login");
    expect(mocks.rpc).toHaveBeenCalledWith("withdraw_account");
    expect(mocks.deleteUser).toHaveBeenCalledWith("auth-id");
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.deleteUser.mock.invocationCallOrder[0],
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("キーが無ければ退会を始めない", async () => {
    mocks.createAdminClient.mockImplementation(() => {
      throw new Error("未設定");
    });
    await expect(run(withdrawAccountAction)).resolves.toEqual({
      formError: "退会できませんでした。",
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("墓石にできなければ Auth を消さない", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "x" } });
    await expect(run(withdrawAccountAction)).resolves.toEqual({
      formError: "退会できませんでした。",
    });
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it.each([
    [
      "error を返す",
      () => mocks.deleteUser.mockResolvedValue({ error: authError }),
    ],
    [
      "例外になる",
      () =>
        mocks.deleteUser.mockRejectedValue(new Error("secret@example.test")),
    ],
  ])("Auth の削除が%sとき、ID だけをログに残して完了する", async (_, fail) => {
    fail();
    await expect(run(withdrawAccountAction)).rejects.toThrow("redirect:/login");
    expect(mocks.signOut).toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0].join(" ")).toContain("auth.users.id=auth-id");
    expect(log.mock.calls[0].join(" ")).not.toContain("secret@example.test");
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
    expect(mocks.deleteUser).toHaveBeenCalledWith("auth-id");
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it("定期実行が先に消していても完了する", async () => {
    mocks.deleteUser.mockResolvedValue({ error: { code: "user_not_found" } });
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/signup",
    );
  });

  it("利用中の人の Auth は消さない", async () => {
    mocks.profile.mockResolvedValue({ data: { id: "p" }, error: null });
    await expect(run(finishWithdrawalAction)).rejects.toThrow(
      "redirect:/communities",
    );
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("利用中かどうか分からなければ消さない", async () => {
    mocks.profile.mockResolvedValue({ data: null, error: { message: "x" } });
    await expect(run(finishWithdrawalAction)).resolves.toEqual(failed);
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("消せなければログアウトせずに知らせる", async () => {
    mocks.deleteUser.mockResolvedValue({ error: authError });
    await expect(run(finishWithdrawalAction)).resolves.toEqual(failed);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
});
