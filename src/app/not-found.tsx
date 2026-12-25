import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/button";
import { FullPageLink } from "@/components/ui/full-page-link";
import { WrongAddress } from "@/components/wrong-address";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh content-center bg-primary px-6 text-on-primary md:px-16">
      <h1 className="text-xl tracking-[-0.5px]">This page isn&apos;t here</h1>
      <WrongAddress />
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <FullPageLink href="/app" className={buttonClass({ variant: "white" })}>
          Go to the inbox
        </FullPageLink>
        <FullPageLink
          href="/app/history"
          className="inline-flex min-h-11 items-center font-bold underline underline-offset-4 focus-on-primary"
        >
          See the history
        </FullPageLink>
      </p>
    </main>
  );
}
