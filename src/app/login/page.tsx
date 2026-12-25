import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WrenMark } from "@/components/ui/wren-mark";
import { getSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { OpenDemoButton, PasswordForm } from "./login-forms";

export const metadata: Metadata = { title: "Sign in" };

/** What the landing page's button couldn't do. */
const DEMO_PROBLEMS: Record<string, string> = {
  busy: "The demo was opened too often from your network. Wait 15 minutes, then try again.",
  failed: "The demo couldn't be opened just now. Try again in a minute.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  if (await getSession()) redirect("/app");
  const problem = DEMO_PROBLEMS[(await searchParams).demo ?? ""];
  return (
    <main className="flex min-h-dvh flex-col bg-primary text-on-primary lg:flex-row">
      <section className="flex flex-1 flex-col justify-between gap-12 px-6 py-8 sm:px-12 lg:p-16">
        <Link
          href="/"
          aria-label="Countwren home"
          className="w-fit rounded-[13px] focus-on-primary"
        >
          <WrenMark size={56} />
        </Link>
        <div>
          <h1 className="max-w-lg text-2xl tracking-[-1px] sm:text-3xl sm:tracking-[-2px]">
            19&nbsp;documents, 8&nbsp;to&nbsp;check
          </h1>
          <p className="mt-4 max-w-md text-md font-medium">
            The demo is a small bookkeeping practice in the middle of its month-end. Open it, find
            the invoice that doesn&apos;t add up, and put it right.
          </p>
          <div className="mt-7">
            <OpenDemoButton />
            {problem && (
              <p role="alert" className="mt-3 max-w-sm font-semibold">
                {problem}
              </p>
            )}
          </div>
        </div>
        <p className="text-label font-medium text-rail-text">Demo: fictional data</p>
      </section>
      <section className="flex flex-col justify-center rounded-t-panel bg-surface px-6 py-10 text-ink sm:px-12 lg:w-md lg:rounded-l-panel lg:rounded-tr-none">
        <h2 className="text-xl tracking-[-0.5px]">Sign in</h2>
        <p className="mt-1 mb-6 text-ink-muted">For people with an account.</p>
        <PasswordForm />
        <dl className="mt-8 rounded-card bg-canvas p-4">
          <dt className="font-bold">Demo account</dt>
          <dd className="num mt-1 font-medium break-all">demo@example.com</dd>
          <dd className="num font-medium break-all">{getEnv().DEMO_PASSWORD}</dd>
        </dl>
      </section>
    </main>
  );
}
