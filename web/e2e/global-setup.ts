import { createClient } from "@supabase/supabase-js";
import { e2eCommunityName, e2eDisplayName, e2eEmail, loadE2eEnv } from "./env";
import { receiveCode } from "./mailpit";

export default async function globalSetup() {
  loadE2eEnv();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Playwright: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY が未設定です。",
    );
  }

  const supabase = createClient(url, anonKey);
  const email = e2eEmail();
  const displayName = e2eDisplayName();
  const communityName = e2eCommunityName();

  const code = await receiveCode(email, async () => {
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) {
      throw new Error(`Playwright: コードを送れませんでした。${error.message}`);
    }
  });
  const { error: loginError } = await supabase.auth.verifyOtp({
    email,
    token: code,
    type: "email",
  });
  if (loginError) {
    throw new Error(
      `Playwright: ログインできませんでした。${loginError.message}`,
    );
  }

  const { error: nameError } = await supabase.rpc("decide_display_name", {
    display_name: displayName,
  });
  if (nameError) {
    throw new Error(
      `Playwright: 表示名を決められませんでした。${nameError.message}`,
    );
  }

  const { data: communities, error: listError } = await supabase
    .from("communities")
    .select("name");
  if (listError) {
    throw new Error(
      `Playwright: 麻雀グループを取得できませんでした。${listError.message}`,
    );
  }
  if (!communities?.some((row) => row.name === communityName)) {
    const { error } = await supabase.rpc("create_community", {
      name: communityName,
    });
    if (error) {
      throw new Error(
        `Playwright: 麻雀グループを作成できませんでした。${error.message}`,
      );
    }
  }
}
