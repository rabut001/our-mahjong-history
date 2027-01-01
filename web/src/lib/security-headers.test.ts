import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/lib/security-headers";

const ALL = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "img-src 'self' https://*.googleusercontent.com https://*.line-scdn.net",
  "style-src 'self' 'unsafe-inline'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");
const OTHERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

function headers(mode: string | undefined, isDev = false) {
  return Object.fromEntries(
    securityHeaders({ mode, isDev }).map(({ key, value }) => [key, value]),
  );
}

describe("securityHeaders", () => {
  it.each([undefined, "", "report-only"])(
    "%j では、使っていないものだけを止め、残りは知らせる",
    (mode) => {
      expect(headers(mode)).toEqual({
        "Content-Security-Policy":
          "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
        "Content-Security-Policy-Report-Only": ALL,
        ...OTHERS,
      });
    },
  );

  it("enforce では、すべて止める", () => {
    expect(headers("enforce")).toEqual({
      "Content-Security-Policy": ALL,
      ...OTHERS,
    });
  });

  it.each(["Enforce", "enforced", "true"])("%j は受け付けない", (mode) => {
    expect(() => headers(mode)).toThrow("CSP_MODE");
  });

  it("開発のときだけ、スクリプトの eval を許す", () => {
    expect(headers("enforce", true)["Content-Security-Policy"]).toBe(
      ALL.replace("'unsafe-inline'", "'unsafe-inline' 'unsafe-eval'"),
    );
  });
});
