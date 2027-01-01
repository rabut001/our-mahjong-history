import type { Metadata } from "next";
import { EmailCodeForm } from "@/components/EmailCodeForm";
import { HOME_PATH } from "@/lib/supabase/paths";

export const metadata: Metadata = {
  title: "アカウント作成",
};

export default function SignupEmailPage() {
  return <EmailCodeForm mode="signup" next={HOME_PATH} />;
}
