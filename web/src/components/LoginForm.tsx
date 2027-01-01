import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { OAuthButtons, OrDivider } from "@/components/OAuthButtons";
import { outlineBlockButtonClass } from "@/components/ui";
import { LOGIN_EMAIL_PATH, SIGNUP_PATH, withNext } from "@/lib/supabase/paths";

type LoginFormProps = {
  next: string;
  callbackError?: string;
};

export function LoginForm({ next, callbackError }: LoginFormProps) {
  return (
    <>
      <AppHeader title="ログイン" />
      <main className="px-4 py-4">
        <OAuthButtons mode="login" next={next} callbackError={callbackError} />
        <div className="mt-6">
          <OrDivider />
        </div>
        <Link
          href={withNext(LOGIN_EMAIL_PATH, next)}
          className={`mt-6 ${outlineBlockButtonClass}`}
        >
          メールアドレスでログイン
        </Link>
        <p className="mt-6 text-center text-base">
          アカウントを持っていない方は{" "}
          <Link href={SIGNUP_PATH} className="underline">
            アカウントを作成
          </Link>
        </p>
      </main>
    </>
  );
}
