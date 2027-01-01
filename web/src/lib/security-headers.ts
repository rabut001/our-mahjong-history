// ブラウザの守りのヘッダー。決まりは docs/tech-stack.md の「ブラウザの守り」。
// next.config.ts から読むので、"@/" は使わない

const TURNSTILE = "https://challenges.cloudflare.com";
/** Google と LINE のアイコンの置き場 */
const AVATARS = "https://*.googleusercontent.com https://*.line-scdn.net";

/** アプリが使っていないもの。知らせるだけのモードでも効かせる */
const UNUSED = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'none'",
];

export function securityHeaders({
  mode,
  isDev,
}: {
  /** 環境変数 CSP_MODE */
  mode: string | undefined;
  isDev: boolean;
}) {
  if (mode && mode !== "report-only" && mode !== "enforce") {
    throw new Error(
      `CSP_MODE は report-only か enforce にしてください: ${mode}`,
    );
  }

  const unused = UNUSED.join("; ");
  const all = [
    "default-src 'self'",
    // 'unsafe-eval' は、React が開発のときだけ使う
    `script-src 'self' 'unsafe-inline' ${isDev ? "'unsafe-eval' " : ""}${TURNSTILE}`,
    `frame-src ${TURNSTILE}`,
    `img-src 'self' ${AVATARS}`,
    "style-src 'self' 'unsafe-inline'",
    "form-action 'self'",
    unused,
  ].join("; ");

  return [
    ...(mode === "enforce"
      ? [{ key: "Content-Security-Policy", value: all }]
      : [
          { key: "Content-Security-Policy", value: unused },
          { key: "Content-Security-Policy-Report-Only", value: all },
        ]),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}
