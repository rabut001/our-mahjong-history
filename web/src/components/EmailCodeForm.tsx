"use client";

import { startTransition, useActionState } from "react";
import { unstable_rethrow } from "next/navigation";
import { AppHeader, HeaderIconButton } from "@/components/AppHeader";
import { ChevronLeftIcon } from "@/components/NavIcons";
import { Field, blockButtonClass, fieldClass } from "@/components/ui";
import {
  sendLoginCodeAction,
  verifyLoginCodeAction,
} from "@/lib/data/auth-actions";
import { parseEmail, parseLoginCode } from "@/lib/domain";
import { LOGIN_PATH, SIGNUP_PATH, withNext } from "@/lib/supabase/paths";

/** 送信ボタンの name="intent" の値 */
type Intent = "send" | "haveCode" | "verify" | "back";

type State = {
  view: "email" | "code";
  email: string;
  code: string;
  /** この画面から送れた宛先。無ければ、コードの画面でもアドレスを入れてもらう */
  sentTo?: string;
  emailError?: string;
  codeError?: string;
  message?: string;
};

const CONNECTION_FAILED_MESSAGE =
  "通信できませんでした。電波の状態を確かめて、もう一度試してください。";

async function nextState(prev: State, formData: FormData): Promise<State> {
  const intent = formData.get("intent") as Intent;
  const base: State = {
    view: prev.view,
    email: String(formData.get("email") ?? prev.email),
    code: String(formData.get("code") ?? ""),
    sentTo: prev.sentTo,
  };

  if (intent === "back") {
    return { view: "email", email: prev.email, code: "" };
  }
  if (intent === "haveCode") {
    return { view: "code", email: base.email, code: "" };
  }

  const email = parseEmail(base.email);
  const code = parseLoginCode(base.code);
  const emailError = email.ok ? undefined : email.error;
  const codeError = intent === "send" || code.ok ? undefined : code.error;
  if (emailError || codeError) {
    return { ...base, emailError, codeError };
  }

  try {
    if (intent === "verify") {
      return { ...base, message: await verifyLoginCodeAction(formData) };
    }

    const failure = await sendLoginCodeAction(formData);
    if (!failure) {
      return {
        view: "code",
        email: base.email,
        code: "",
        sentTo: base.email.trim(),
        message:
          prev.view === "code"
            ? "新しいコードを送りました。前のコードは使えません。"
            : undefined,
      };
    }
    if (failure.field === "email") {
      return { ...base, emailError: failure.message };
    }
    return {
      ...base,
      view: failure.tooSoon ? "code" : prev.view,
      message: failure.message,
    };
  } catch (error) {
    // ログインできたときの移動は、例外として届く
    unstable_rethrow(error);
    return { ...base, message: CONNECTION_FAILED_MESSAGE };
  }
}

type EmailCodeFormProps = {
  mode: "login" | "signup";
  next: string;
};

/** メールアドレスを入れ、届いたコードを入れる。初めての人も、登録のある人も同じ */
export function EmailCodeForm({ mode, next }: EmailCodeFormProps) {
  const [state, dispatch, pending] = useActionState(nextState, {
    view: "email",
    email: "",
    code: "",
  });
  const login = mode === "login";
  const title = login ? "ログイン" : "アカウント作成";

  function goBack() {
    const formData = new FormData();
    formData.set("intent", "back");
    startTransition(() => dispatch(formData));
  }

  const message = state.message ? (
    <p className="text-sm leading-6 text-muted">{state.message}</p>
  ) : null;
  const emailField = (
    <Field label="メールアドレス" error={state.emailError}>
      <input
        type="email"
        name="email"
        autoComplete="email"
        defaultValue={state.email}
        className={fieldClass}
      />
    </Field>
  );

  if (state.view === "email") {
    return (
      <>
        <AppHeader
          title={title}
          backHref={login ? withNext(LOGIN_PATH, next) : SIGNUP_PATH}
          showHome={false}
        />
        <main className="px-4 py-4">
          <p className="text-sm leading-6 text-muted">
            {login
              ? "ログイン用の8桁のコードを、メールで送ります。はじめての方も、ここから登録できます。"
              : "登録用の8桁のコードを、メールで送ります。登録済みの方は、そのままログインできます。"}
          </p>
          <form
            key="email"
            action={dispatch}
            noValidate
            className="mt-6 space-y-6"
          >
            <input type="hidden" name="next" value={next} />
            {emailField}
            {message}
            <button
              type="submit"
              name="intent"
              value="send"
              disabled={pending}
              className={`${blockButtonClass} disabled:opacity-60`}
            >
              コードを送る
            </button>
            <p className="text-center text-sm">
              <button
                type="submit"
                name="intent"
                value="haveCode"
                disabled={pending}
                className="underline"
              >
                コードを受け取っている方
              </button>
            </p>
          </form>
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader
        title={title}
        back={
          <HeaderIconButton label="戻る" onClick={goBack}>
            <ChevronLeftIcon />
          </HeaderIconButton>
        }
        showHome={false}
      />
      <main className="px-4 py-4">
        <p className="text-sm leading-6">
          {state.sentTo
            ? `${state.sentTo} に、8桁のコードを送りました。`
            : "コードを送った先のメールアドレスと、届いた8桁のコードを入力してください。"}
        </p>
        <p className="mt-2 text-sm leading-6 text-muted">
          使えるのは、いちばん新しいコードだけで、送ってから10分間です。届かないときは、迷惑メールフォルダと、メールアドレスに間違いがないかを確かめてください。
        </p>
        <form
          key="code"
          action={dispatch}
          noValidate
          className="mt-6 space-y-6"
        >
          <input type="hidden" name="next" value={next} />
          {state.sentTo ? (
            <input type="hidden" name="email" value={state.sentTo} />
          ) : (
            emailField
          )}
          <Field label="コード" error={state.codeError}>
            <input
              type="text"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus={Boolean(state.sentTo)}
              defaultValue={state.code}
              className={fieldClass}
            />
          </Field>
          {message}
          <button
            type="submit"
            name="intent"
            value="verify"
            disabled={pending}
            className={`${blockButtonClass} disabled:opacity-60`}
          >
            {login ? "ログインする" : "登録する"}
          </button>
          <p className="text-center text-sm">
            <button
              type="submit"
              name="intent"
              value="send"
              disabled={pending}
              className="underline"
            >
              コードをもう一度送る
            </button>
          </p>
        </form>
      </main>
    </>
  );
}
