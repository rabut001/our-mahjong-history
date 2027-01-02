// Cloudflare Turnstile（ロボット対策の確認）。決まりは docs/auth.md の「ロボット対策の確認」

type TurnstileApi = {
  render(
    container: HTMLElement,
    options: Record<string, unknown>,
  ): string | undefined;
  remove(widgetId: string): void;
};

/** "interactive" は、本人の操作を待っているところ。結果が出たら知らせる */
export type TurnstileResult = { token: string } | "failed" | "interactive";

const SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** 読み込みと確認を待つ長さ。本人の操作を待つ間は数えない */
const TIMEOUT_MS = 20_000;

let loading: Promise<TurnstileApi> | null = null;

/** 読み込めなかったときは、次に呼ばれたときに読み込み直す */
function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error("turnstile is not available"));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const { turnstile } = window as { turnstile?: TurnstileApi };
      if (turnstile) {
        resolve(turnstile);
      } else {
        fail();
      }
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** トークンは 1 回しか使えないので、頼まれるたびに確認を始め、終わったら片付ける */
export function createTurnstile(siteKey: string) {
  let container: HTMLElement | null = null;
  let cancel = () => {};
  let interactive = false;
  let settled: { token: string } | "failed" | null = null;

  function start(onSettled: () => void) {
    return new Promise<TurnstileResult>((resolve) => {
      let active = true;
      let remove = () => {};

      cancel = () => {
        active = false;
        interactive = false;
        settled = null;
        clearTimeout(timer);
        remove();
        remove = () => {};
        resolve("failed");
      };
      function finish(result: { token: string } | "failed") {
        if (!active) {
          return;
        }
        if (interactive) {
          interactive = false;
          settled = result;
          onSettled();
          return;
        }
        resolve(result);
        cancel();
      }
      const timer = setTimeout(() => finish("failed"), TIMEOUT_MS);

      loadTurnstile()
        .then((api) => {
          if (!active || !container) {
            return;
          }
          const id = api.render(container, {
            sitekey: siteKey,
            appearance: "interaction-only",
            size: "flexible",
            theme: "light",
            language: "ja",
            retry: "never",
            "response-field": false,
            callback: (token: string) => finish({ token }),
            "error-callback": () => {
              finish("failed");
              return true;
            },
            "unsupported-callback": () => finish("failed"),
            "before-interactive-callback": () => {
              if (active) {
                interactive = true;
                clearTimeout(timer);
                resolve("interactive");
              }
            },
          });
          if (id) {
            remove = () => api.remove(id);
          }
          // render の中で結果が出ていたら、ここで片付ける
          if (!active) {
            remove();
          }
        })
        .catch(() => finish("failed"));
    });
  }

  return {
    /** 確認の欄を置く要素の ref */
    attach(element: HTMLElement) {
      container = element;
      // 送るときに待たせないように、先に読み込む
      loadTurnstile().catch(() => {});
      return () => {
        cancel();
        container = null;
      };
    },
    async request(onSettled: () => void): Promise<TurnstileResult> {
      if (interactive) {
        return "interactive";
      }
      const result = settled;
      cancel();
      return result ?? start(onSettled);
    },
    cancel: () => cancel(),
  };
}
