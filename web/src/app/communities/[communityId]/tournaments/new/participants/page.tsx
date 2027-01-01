import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { NewTournamentParticipantsForm } from "@/components/TournamentDraft";
import { getCommunityDetail } from "@/lib/data";

export const metadata: Metadata = {
  title: "参加者を追加",
};

type PageProps = {
  params: Promise<{ communityId: string }>;
};

export const dynamic = "force-dynamic";

export default async function NewTournamentParticipantsPage({
  params,
}: PageProps) {
  const { communityId } = await params;
  const community = await getCommunityDetail(communityId);
  if (!community) {
    notFound();
  }

  const returnPath = `/communities/${community.id}/tournaments/new`;

  return (
    <>
      <AppHeader title="参加者を追加" backHref={returnPath} />
      <main className="px-4 py-4">
        <p className="mb-4 text-sm text-muted">
          追加したい人を選んで「追加する」を押してください。
        </p>
        <NewTournamentParticipantsForm
          viewerId={community.viewerId}
          returnPath={returnPath}
          members={community.members.map((member) => ({
            userId: member.userId,
            displayName: member.displayName,
          }))}
        />
      </main>
    </>
  );
}
