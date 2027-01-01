"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useRef,
  useState,
} from "react";
import { unstable_rethrow } from "next/navigation";
import { AppHeader, HeaderIconButton } from "@/components/AppHeader";
import { ChevronLeftIcon } from "@/components/NavIcons";
import { Field, blockButtonClass, fieldClass } from "@/components/ui";
import {
  sendLoginCodeAction,
  verifyLoginCodeAction,
} from "@/lib/data/auth-actions";
import { parseEmail, parseLoginCode } from "@/lib/domain";
import { turnstileSiteKey } from "@/lib/supabase/env";
import { LOGIN_PATH, SIGNUP_PATH, withNext } from "@/lib/supabase/paths";
import { createTurnstile, type TurnstileResult } from "@/lib/turnstile";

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
  /** Google / LINE も案内する */
  otherWays?: boolean;
  /** ロボット対策の確認で、本人の操作を待っている */
  confirming?: boolean;
};

/** ロボット対策の確認。鍵が無い環境では無い */
type Captcha = {
  request(): Promise<TurnstileResult>;
  cancel(): void;
};

// 連打の制限（docs/auth.md）で止められたときも、ここに来る
const CONNECTION_FAILED_MESSAGE =
  "通信できませんでした。電波の状態を確かめて、もう一度試してください。何度も続くときは、10分ほど待ってからにしてください。";

async function nextState(
  prev: State,
  formData: FormData,
  captcha: Captcha | null,
): Promise<State> {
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
  if (intent !== "send" || emailError) {
    captcha?.cancel();
  }
  if (emailError || codeError) {
    return { ...base, emailError, codeError };
  }

  try {
    if (intent === "verify") {
      return { ...base, message: await verifyLoginCodeAction(formData) };
    }

    if (captcha) {
      const result = await captcha.request();
      if (result === "interactive") {
        return {
          ...base,
          confirming: true,
          message: "下の確認が終わると、コードを送ります。",
        };
      }
      // 確認が済まなくても送り、断るかどうかは Auth に任せる（docs/auth.md）
      if (result !== "failed") {
        formData.set("captchaToken", result.token);
      }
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
      otherWays: failure.otherWays,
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
  const sendButton = useRef<HTMLButtonElement>(null);
  const [turnstile] = useState(() =>
    turnstileSiteKey ? createTurnstile(turnstileSiteKey) : null,
  );
  const attachTurnstile = useCallback(
    (element: HTMLDivElement) => turnstile?.attach(element),
    [turnstile],
  );
  const [state, dispatch, pending] = useActionState(
    (prev: State, formData: FormData) =>
      nextState(
        prev,
        formData,
        turnstile && {
          // 本人の操作が終わったら、もう一度送信する。そのときに結果を受け取る
          request: () =>
            turnstile.request(() =>
              sendButton.current?.form?.requestSubmit(sendButton.current),
            ),
          cancel: turnstile.cancel,
        },
      ),
    { view: "email", email: "", code: "" },
  );
  const login = mode === "login";
  const title = login ? "ログイン" : "アカウント作成";

  function goBack() {
    const formData = new FormData();
    formData.set("intent", "back");
    startTransition(() => dispatch(formData));
  }

  const message = state.message ? (
    <div className="space-y-2 text-sm leading-6 text-muted">
      <p>{state.message}</p>
      {state.otherWays ? (
        <p>
          {login
            ? "GoogleやLINEで登録した方は、戻って、その方法でログインできます。"
            : "戻って、GoogleやLINEで登録することもできます。"}
        </p>
      ) : null}
    </div>
  ) : null;
  const turnstileBox = turnstile ? (
    <div
      ref={attachTurnstile}
      className={state.confirming ? "mb-4" : undefined}
    />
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
            <div>
              {turnstileBox}
              <button
                ref={sendButton}
                type="submit"
                name="intent"
                value="send"
                disabled={pending}
                className={`${blockButtonClass} disabled:opacity-60`}
              >
                コードを送る
              </button>
            </div>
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
          <div className="text-center text-sm">
            {turnstileBox}
            <button
              ref={sendButton}
              type="submit"
              name="intent"
              value="send"
              disabled={pending}
              className="underline"
            >
              コードをもう一度送る
            </button>
          </div>
        </form>
      </main>
    </>
  );
}
