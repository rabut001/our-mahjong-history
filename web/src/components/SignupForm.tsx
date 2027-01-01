import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { OAuthButtons } from "@/components/OAuthButtons";
import { HOME_PATH, LOGIN_PATH, SIGNUP_EMAIL_PATH } from "@/lib/supabase/paths";

export function SignupForm({ callbackError }: { callbackError?: string }) {
  return (
    <>
      <AppHeader
        title="アカウント作成"
        backHref={LOGIN_PATH}
        showHome={false}
      />
      <main className="px-4 py-4">
        <OAuthButtons
          mode="signup"
          next={HOME_PATH}
          callbackError={callbackError}
        />
        <p className="mt-6 text-center text-base">
          <Link href={SIGNUP_EMAIL_PATH} className="underline">
            メールアドレスで登録
          </Link>
        </p>
        <p className="mt-6 text-center text-sm">
          すでにアカウントがある方は{" "}
          <Link href={LOGIN_PATH} className="underline">
            ログイン
          </Link>
        </p>
      </main>
    </>
  );
}
