import { cookies } from "next/headers";
import { createSupabaseClient } from "@/lib/supabase/client";

export async function createClient(options?: { startsOAuth?: boolean }) {
  const cookieStore = await cookies();

  return createSupabaseClient(
    {
      getAll: () => cookieStore.getAll(),
      set(name, value, cookieOptions) {
        try {
          cookieStore.set(name, value, cookieOptions);
        } catch {
          // Server Component から呼ばれた場合は cookie を書けない
        }
      },
    },
    options,
  );
}
