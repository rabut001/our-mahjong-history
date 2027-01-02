import type { Metadata } from "next";
import { EmailCodeForm } from "@/components/EmailCodeForm";
import { safeReturnPath } from "@/lib/supabase/paths";

export const metadata: Metadata = {
  title: "ログイン",
};

type LoginEmailPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function LoginEmailPage({
  searchParams,
}: LoginEmailPageProps) {
  const { next } = await searchParams;
  return <EmailCodeForm mode="login" next={safeReturnPath(next)} />;
}
