"use client";

import { Button } from "@/components/ui/button";

/** For the pages outside the app: the front page, sign-in and the styleguide. */
export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main
      role="alert"
      className="grid min-h-dvh content-center justify-items-start bg-primary px-6 text-on-primary md:px-16"
    >
      <h1 className="text-xl tracking-[-0.5px]">This page didn&apos;t load</h1>
      <p className="mt-2 mb-6 text-md">The fault is ours. Try again in a moment.</p>
      <Button variant="white" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
