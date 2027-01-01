import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { JoinForm } from "@/components/JoinForm";
import { joinCommunityAction } from "@/lib/data/community-actions";
import { requireActiveProfile } from "@/lib/data/auth";

export const metadata: Metadata = {
  title: "招待コードで参加",
};

export default async function JoinPage() {
  await requireActiveProfile();

  return (
    <>
      <AppHeader title="招待コードで参加" backHref="/communities" />
      <main className="px-4 py-4">
        <JoinForm action={joinCommunityAction} />
      </main>
    </>
  );
}
