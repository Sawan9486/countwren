"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AppError({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div role="alert" className="w-full max-w-lg rounded-card bg-surface">
        <EmptyState
          title="This page didn't load"
          action={<Button onClick={reset}>Try again</Button>}
        >
          Your documents are safe. Try again in a moment.
        </EmptyState>
      </div>
    </main>
  );
}
