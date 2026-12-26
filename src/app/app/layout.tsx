import type { ReactNode } from "react";
import { AtWork } from "@/components/at-work";
import { ReadingProvider } from "@/components/reading/provider";
import { selectMode } from "@/lib/ai/mode";
import { requireUser } from "@/lib/auth";
import { getEnv } from "@/lib/env";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  const env = getEnv();
  return (
    <ReadingProvider serverMode={selectMode(env)} ownKeyAllowed={env.NEXT_PUBLIC_ALLOW_BYOK}>
      {children}
      <AtWork />
    </ReadingProvider>
  );
}
