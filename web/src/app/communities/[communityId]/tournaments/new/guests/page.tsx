import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { NewTournamentGuestForm } from "@/components/TournamentDraft";
import { getCommunityDetail } from "@/lib/data";

export const metadata: Metadata = {
  title: "ゲスト参加者を追加",
};

type PageProps = {
  params: Promise<{ communityId: string }>;
};

export const dynamic = "force-dynamic";

export default async function NewTournamentGuestPage({ params }: PageProps) {
  const { communityId } = await params;
  const community = await getCommunityDetail(communityId);
  if (!community) {
    notFound();
  }

  const returnPath = `/communities/${community.id}/tournaments/new`;

  return (
    <>
      <AppHeader title="ゲスト参加者を追加" backHref={returnPath} />
      <main className="px-4 py-4">
        <NewTournamentGuestForm
          viewerId={community.viewerId}
          returnPath={returnPath}
        />
      </main>
    </>
  );
}
