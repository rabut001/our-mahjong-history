import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOwnProfile, isDisplayNameUndecided } from "@/lib/data/auth";
import { DISPLAY_NAME_PATH } from "@/lib/supabase/paths";
import { toProfile } from "@/lib/data/mappers";
import { countFromEmbed } from "@/lib/data/helpers";
import type { HomeCommunity, HomePageData } from "@/lib/data/types";

export async function getHomePageData(): Promise<HomePageData | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const { data: profileRow, error: profileError } =
    await getOwnProfile(supabase);

  if (profileError) {
    throw new Error("プロフィールを取得できませんでした。");
  }

  if (profileRow && isDisplayNameUndecided(profileRow)) {
    redirect(DISPLAY_NAME_PATH);
  }

  const { data: communityRows, error: communityError } = await supabase
    .from("communities")
    .select("id, name, community_memberships(count)")
    .order("created_at", { ascending: false });

  if (communityError) {
    throw new Error("麻雀グループを取得できませんでした。");
  }

  const communities: HomeCommunity[] = (communityRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    memberCount: countFromEmbed(row.community_memberships),
  }));

  return {
    profile: profileRow ? toProfile(profileRow) : null,
    communities,
  };
}
