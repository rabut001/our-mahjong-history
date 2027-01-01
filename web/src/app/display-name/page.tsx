import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DisplayNameForm } from "@/components/DisplayNameForm";
import {
  getOwnProfile,
  isDisplayNameUndecided,
  requireSession,
} from "@/lib/data/auth";
import { decideDisplayNameAction } from "@/lib/data/profile-actions";
import { HOME_PATH, safeReturnPath } from "@/lib/supabase/paths";

export const metadata: Metadata = {
  title: "表示名の登録",
};

export const dynamic = "force-dynamic";

type DisplayNamePageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function DisplayNamePage({
  searchParams,
}: DisplayNamePageProps) {
  const next = safeReturnPath((await searchParams).next);
  const { supabase } = await requireSession();
  const { data, error } = await getOwnProfile(supabase);
  if (error) {
    throw new Error("プロフィールを取得できませんでした。");
  }
  // 退会が終わっていない人には、トップが案内を出す
  if (!data) {
    redirect(HOME_PATH);
  }
  if (!isDisplayNameUndecided(data)) {
    redirect(next);
  }
  return <DisplayNameForm next={next} action={decideDisplayNameAction} />;
}
