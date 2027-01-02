import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { NewTournamentForm } from "@/components/TournamentDraft";
import { getCommunityDetail } from "@/lib/data";
import { createTournamentAction } from "@/lib/data/tournament-actions";
import { tokyoYmd } from "@/lib/domain";

export const metadata: Metadata = {
  title: "大会を作成",
};

type NewTournamentPageProps = {
  params: Promise<{ communityId: string }>;
};

export const dynamic = "force-dynamic";

export default async function NewTournamentPage({
  params,
}: NewTournamentPageProps) {
  const { communityId } = await params;
  const community = await getCommunityDetail(communityId);
  if (!community) {
    notFound();
  }

  return (
    <>
      <AppHeader title="大会を作成" backHref={`/communities/${community.id}`} />
      <main className="px-4 py-4">
        <NewTournamentForm
          viewerId={community.viewerId}
          communityId={community.id}
          path={`/communities/${community.id}/tournaments/new`}
          today={tokyoYmd()}
          members={community.members.map((member) => ({
            userId: member.userId,
            displayName: member.displayName,
          }))}
          rules={community.rules.map((rule) => ({
            id: rule.id,
            name: rule.name,
            inUse: false,
          }))}
          action={createTournamentAction}
        />
      </main>
    </>
  );
}
