import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { requireUser } from "@/lib/auth";
import { countByStatus } from "@/lib/documents";
import { Button } from "./button";
import { AppModeTag } from "@/components/reading/provider";
import { Rail, type RailKey } from "./rail";

/** The rail and page header shared by every page except the main screen. */
export async function AppShell({
  current,
  title,
  intro,
  children,
}: {
  current: RailKey | null;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  const user = await requireUser();
  const counts = await countByStatus(user);
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Rail current={current} counts={{ inbox: counts.inbox, ready: counts.ready }} />
      <div className="flex min-w-0 flex-1 flex-col px-4 pt-6 pb-24 md:px-8 md:pb-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl tracking-[-0.5px]">{title}</h1>
            {intro && <p className="mt-0.5 text-ink-muted">{intro}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppModeTag />
            <form action={signOut}>
              <Button type="submit" variant="plain" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mt-10 text-label text-ink-muted">Demo: fictional data</footer>
      </div>
    </div>
  );
}
