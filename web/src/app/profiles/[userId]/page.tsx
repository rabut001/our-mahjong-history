import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { Avatar } from "@/components/Avatar";
import { DangerAction } from "@/components/DangerAction";
import {
  communityIdFromPath,
  getCommunityInvite,
  getProfileDetail,
  isMemberOfCommunity,
} from "@/lib/data";
import { removeMemberAction } from "@/lib/data/community-actions";
import { isInviteActive } from "@/lib/domain";

const REMOVE_BODY =
  "外すと、この麻雀グループの大会と試合は見られなくなります。過去の記録は残ります。";
const REMOVE_INVITE_NOTE =
  "今の招待コードも使えなくなります。ほかの人を招待するときは、新しく発行してください。";

type ProfileDetailPageProps = {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ from?: string }>;
};

function safeBackHref(from: string | undefined): string {
  if (
    from &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    !from.includes("://")
  ) {
    return from;
  }
  return "/communities";
}

export async function generateMetadata({
  params,
}: ProfileDetailPageProps): Promise<Metadata> {
  const { userId } = await params;
  const profile = await getProfileDetail(userId);
  return {
    title: profile?.displayName ?? "ユーザ",
  };
}

export const dynamic = "force-dynamic";

export default async function ProfileDetailPage({
  params,
  searchParams,
}: ProfileDetailPageProps) {
  const { userId } = await params;
  const { from } = await searchParams;
  const profile = await getProfileDetail(userId);
  if (!profile) {
    notFound();
  }

  const communityId = communityIdFromPath(from);
  const canRemove =
    Boolean(communityId) &&
    !profile.isCurrentUser &&
    communityId !== null &&
    (await isMemberOfCommunity(communityId, profile.id));
  const invite =
    canRemove && communityId ? await getCommunityInvite(communityId) : null;
  const removeBody =
    invite && isInviteActive(invite.expiresAt)
      ? `${REMOVE_BODY}${REMOVE_INVITE_NOTE}`
      : REMOVE_BODY;

  return (
    <>
      <AppHeader title={profile.displayName} backHref={safeBackHref(from)} />
      <main className="px-4 py-4">
        <div className="text-center">
          <Avatar
            url={profile.avatarUrl}
            name={profile.displayName}
            sizeClass="h-20 w-20 text-xl"
            className="mx-auto"
          />
          <p className="mt-3 font-medium">{profile.displayName}</p>
        </div>
        {profile.comment ? (
          <p className="mt-6 whitespace-pre-wrap text-sm leading-5 text-muted">
            {profile.comment}
          </p>
        ) : null}
        {canRemove && communityId ? (
          <DangerAction
            label="このメンバーを外す"
            dialogTitle="このメンバーを外しますか？"
            dialogBody={removeBody}
            confirmLabel="外す"
            doneHref={`/communities/${communityId}`}
            action={removeMemberAction}
            hiddenFields={{ communityId, userId: profile.id }}
          />
        ) : null}
      </main>
    </>
  );
}
