import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

/** Beside the list, which stays. */
export default function DocumentNotFound() {
  return (
    <section className="min-w-0 px-4 pt-6 pb-10 md:px-5 xl:col-span-2 xl:px-6">
      <h2 className="text-lg tracking-[-0.3px]">That document isn&apos;t here</h2>
      <p className="mt-1 mb-5 max-w-xl text-ink-muted">
        It may have been deleted: uploaded files are kept for 24&nbsp;hours.
      </p>
      <Link href="/app" className={buttonClass()}>
        Go to the inbox
      </Link>
    </section>
  );
}
