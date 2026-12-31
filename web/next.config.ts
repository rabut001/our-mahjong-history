import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // リポジトリ直下の AGENTS.md を正とするため、Next.js による自動生成はしない
  agentRules: false,
  // 既定では next dev のたびに web/AGENTS.md が作られる。
  // 止めると Next.js の脆弱性のお知らせも出なくなる（docs/changes/018-disable-agent-upgrade/）
  experimental: { agentUpgrade: false },
};

export default nextConfig;
