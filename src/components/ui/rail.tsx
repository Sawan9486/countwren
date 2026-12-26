import { IconCheck, IconDownload, IconHistory, IconInbox, IconLogout } from "@tabler/icons-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { FullPageLink } from "./full-page-link";
import { WrenMark } from "./wren-mark";

const ITEMS = [
  { key: "inbox", label: "Inbox", href: "/app", Icon: IconInbox },
  { key: "ready", label: "Ready", href: "/app/ready", Icon: IconCheck },
  { key: "history", label: "History", href: "/app/history", Icon: IconHistory },
  { key: "exports", label: "Exports", href: "/app/exports", Icon: IconDownload },
] as const;

export type RailKey = (typeof ITEMS)[number]["key"];

/** The blue rail. On phones it becomes a bar at the bottom. */
export function Rail({
  current,
  counts = {},
  hideOnPhone,
  onSignOut,
  fromPublicPage,
}: {
  current: RailKey | null;
  counts?: Partial<Record<RailKey, number>>;
  hideOnPhone?: boolean;
  /** Shown at the foot of the rail. On phones the page itself has to offer it. */
  onSignOut?: () => Promise<void>;
  /** In the styleguide. The app needs its own content policy, so the links load a full page. */
  fromPublicPage?: boolean;
}) {
  const ItemLink = fromPublicPage ? FullPageLink : Link;
  return (
    <nav
      aria-label="Main"
      className={cn(
        "z-30 flex bg-primary",
        "fixed inset-x-0 bottom-0 h-16 items-center px-1 pb-[env(safe-area-inset-bottom)]",
        "md:sticky md:inset-x-auto md:top-0 md:h-dvh md:w-(--rail-width) md:shrink-0 md:flex-col md:px-0 md:py-5",
        hideOnPhone && "max-md:hidden",
      )}
    >
      <Link
        href="/"
        aria-label="Countwren home"
        className="mb-6 hidden rounded-[13px] focus-on-primary md:block"
      >
        <WrenMark />
      </Link>
      <ul className="flex w-full justify-around md:flex-1 md:flex-col md:items-center md:justify-start md:gap-2 md:overflow-y-auto">
        {ITEMS.map(({ key, label, href, Icon }) => (
          <li key={key}>
            <ItemLink
              href={href}
              aria-current={current === key ? "page" : undefined}
              className={cn(
                "relative flex min-h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-doc px-0.5 text-[0.6875rem] leading-4 font-semibold focus-on-primary focus-visible:-outline-offset-2 md:min-h-14 md:w-15 md:text-xs",
                current === key
                  ? "bg-surface text-primary focus-visible:outline-primary"
                  : "text-rail-text hover:bg-primary-strong hover:text-on-primary",
              )}
            >
              <span className="relative">
                <Icon size={20} stroke={2} aria-hidden="true" />
                {!!counts[key] && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "num absolute -top-1 left-full -ml-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[0.6875rem] leading-none font-bold",
                      current === key
                        ? "bg-primary text-on-primary ring-2 ring-surface"
                        : "bg-surface text-primary",
                    )}
                  >
                    {counts[key]}
                  </span>
                )}
              </span>
              {label}
              {!!counts[key] && <span className="sr-only">, {counts[key]} waiting</span>}
            </ItemLink>
          </li>
        ))}
      </ul>
      {onSignOut && (
        <form action={onSignOut} className="max-md:hidden">
          <button
            type="submit"
            className="flex min-h-14 w-15 flex-col items-center justify-center gap-0.5 rounded-doc text-xs font-semibold text-rail-text focus-on-primary hover:bg-primary-strong hover:text-on-primary focus-visible:-outline-offset-2"
          >
            <IconLogout size={20} stroke={2} aria-hidden="true" />
            Sign out
          </button>
        </form>
      )}
    </nav>
  );
}
