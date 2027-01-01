import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // リポジトリ直下の AGENTS.md を正とするため、Next.js による自動生成はしない
  agentRules: false,
  // 既定では next dev のたびに web/AGENTS.md が作られる。
  // 止めると Next.js の脆弱性のお知らせも出なくなる（docs/changes/018-disable-agent-upgrade/）
  experimental: { agentUpgrade: false },
  // next/image は使っていない。使うときは外す
  images: { unoptimized: true },
  headers: async () => [
    {
      source: "/:path*",
      headers: securityHeaders({
        mode: process.env.CSP_MODE,
        isDev: process.env.NODE_ENV === "development",
      }),
    },
    // 画面のデータ（RSC）の応答に、文字コードまで付ける。Server Action は対象にしない
    // （docs/tech-stack.md の「応答の種類」）
    {
      source: "/((?!_next/|auth/callback).*)",
      has: [{ type: "header", key: "rsc" }],
      headers: [
        { key: "Content-Type", value: "text/x-component; charset=utf-8" },
      ],
    },
  ],
};

export default nextConfig;
