import type { ReactNode } from "react";
import { TournamentDraftProvider } from "@/components/TournamentDraft";

export default function NewTournamentLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <TournamentDraftProvider>{children}</TournamentDraftProvider>;
}
