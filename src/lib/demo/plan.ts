/** Who did what and when in the demo workspace. Times are UTC, which is also UK time in November. */

import { FIRMS } from "../samples/firms.ts";

export type Person = "ruth" | "dev" | "megan" | "demo";

export const PEOPLE: Record<
  Person,
  { name: string; email: string; role: "owner" | "bookkeeper" | "demo" }
> = {
  ruth: { name: "Ruth", email: "ruth@example.com", role: "owner" },
  dev: { name: "Dev", email: "dev@example.com", role: "bookkeeper" },
  megan: { name: "Megan", email: "megan@example.com", role: "bookkeeper" },
  demo: { name: "Demo visitor", email: "demo@example.com", role: "demo" },
};

export type ClientKey = "pottery" | "florist" | "interiors";

export const CLIENTS: Record<
  ClientKey,
  { name: string; country: string; tax_id: string; aliases: string[] }
> = {
  pottery: {
    name: FIRMS.pottery.name,
    country: "GB",
    tax_id: "GB 284 6173 50",
    aliases: FIRMS.pottery.aliases!,
  },
  florist: {
    name: FIRMS.florist.name,
    country: "US",
    tax_id: "00-3829156",
    aliases: FIRMS.florist.aliases!,
  },
  interiors: {
    name: FIRMS.interiors.name,
    country: "IN",
    tax_id: "27AAQFS5678M1Z2",
    aliases: FIRMS.interiors.aliases!,
  },
};

export interface SeedStep {
  client: ClientKey;
  by: Person;
  uploaded: string;
  /** Left out while the document waits for review. */
  outcome?: { status: "ready" | "exported" | "rejected"; by: Person; at: string };
}

export const STEPS: Record<string, SeedStep> = {
  S01: {
    client: "florist",
    by: "megan",
    uploaded: "2026-11-03T15:20:00Z",
    outcome: { status: "ready", by: "megan", at: "2026-11-18T10:05:00Z" },
  },
  S02: {
    client: "florist",
    by: "megan",
    uploaded: "2026-11-05T15:02:00Z",
    outcome: { status: "ready", by: "megan", at: "2026-11-18T10:09:00Z" },
  },
  S03: { client: "florist", by: "megan", uploaded: "2026-11-23T15:31:00Z" },
  S04: {
    client: "florist",
    by: "megan",
    uploaded: "2026-11-05T15:03:00Z",
    outcome: { status: "ready", by: "megan", at: "2026-11-18T10:11:00Z" },
  },
  S05: { client: "florist", by: "megan", uploaded: "2026-11-22T14:40:00Z" },
  S06: {
    client: "florist",
    by: "megan",
    uploaded: "2026-11-13T16:12:00Z",
    outcome: { status: "ready", by: "megan", at: "2026-11-20T15:26:00Z" },
  },
  S07: { client: "florist", by: "megan", uploaded: "2026-11-21T15:08:00Z" },
  S08: {
    client: "pottery",
    by: "ruth",
    uploaded: "2026-11-04T09:14:00Z",
    outcome: { status: "exported", by: "ruth", at: "2026-11-19T09:32:00Z" },
  },
  S09: {
    client: "pottery",
    by: "ruth",
    uploaded: "2026-11-09T09:41:00Z",
    outcome: { status: "exported", by: "ruth", at: "2026-11-19T09:36:00Z" },
  },
  S10: {
    client: "pottery",
    by: "ruth",
    uploaded: "2026-11-12T10:18:00Z",
    outcome: { status: "ready", by: "ruth", at: "2026-11-19T09:44:00Z" },
  },
  S11: { client: "pottery", by: "ruth", uploaded: "2026-11-22T10:06:00Z" },
  S12: { client: "pottery", by: "ruth", uploaded: "2026-11-21T09:55:00Z" },
  S13: {
    client: "pottery",
    by: "ruth",
    uploaded: "2026-11-20T09:12:00Z",
    outcome: { status: "rejected", by: "ruth", at: "2026-11-22T10:02:00Z" },
  },
  S14: {
    client: "interiors",
    by: "dev",
    uploaded: "2026-11-09T07:25:00Z",
    outcome: { status: "ready", by: "dev", at: "2026-11-20T07:48:00Z" },
  },
  S15: {
    client: "interiors",
    by: "dev",
    uploaded: "2026-11-06T07:10:00Z",
    outcome: { status: "ready", by: "dev", at: "2026-11-20T07:52:00Z" },
  },
  S16: {
    client: "interiors",
    by: "dev",
    uploaded: "2026-11-12T07:33:00Z",
    outcome: { status: "exported", by: "dev", at: "2026-11-20T07:58:00Z" },
  },
  S17: { client: "interiors", by: "dev", uploaded: "2026-11-24T14:05:00Z" },
  S18: { client: "interiors", by: "dev", uploaded: "2026-11-24T14:05:01Z" },
  S19: { client: "interiors", by: "dev", uploaded: "2026-11-24T14:05:02Z" },
};

/** These came in together. */
export const BATCH: readonly string[] = ["S17", "S18", "S19"];

export const EXPORTS = [
  {
    ref: "EX-0001",
    format: "xlsx",
    samples: ["S08", "S09"],
    by: "ruth",
    daysAgo: 3,
    time: "16:20",
  },
  {
    ref: "EX-0002",
    format: "csv_documents",
    samples: ["S16"],
    by: "dev",
    daysAgo: 2,
    time: "08:15",
  },
] as const;

/** Exports can be downloaded for 30 days, so these are always a few days old when the demo is reset. */
export function exportedAt(file: (typeof EXPORTS)[number]): Date {
  const day = new Date(Date.now() - file.daysAgo * 86_400_000).toISOString().slice(0, 10);
  return new Date(`${day}T${file.time}:00Z`);
}
