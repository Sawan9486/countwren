import { z } from "zod";
import type { documentStatus } from "../db/schema";

type Status = (typeof documentStatus.enumValues)[number];

/** The tabs above the table. "To check" is everything a person still has to look at. */
export const TABS = {
  all: null,
  check: ["uploaded", "extracting", "failed", "needs_review"],
  ready: ["ready"],
  exported: ["exported"],
  rejected: ["rejected"],
} as const satisfies Record<string, readonly Status[] | null>;
export type Tab = keyof typeof TABS;

const text = (max: number) => z.string().trim().min(1).max(max);
const amount = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/);
const yes = z.literal("1");

/** What the table can be narrowed to. The names are the ones in the page's address. */
export const DocumentFilter = z.strictObject({
  status: z.enum(["check", "ready", "exported", "rejected"]).optional(),
  /** A client's id, or "none" for documents without one. */
  client: z.union([z.uuid(), z.literal("none")]).optional(),
  supplier: text(200).optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  /** Which date `from` and `to` are about. Without it, the invoice's own. */
  by: z.literal("received").optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  min: amount.optional(),
  max: amount.optional(),
  errors: yes.optional(),
  warnings: yes.optional(),
  /** Words to look for in the supplier, the number and the lines. */
  q: text(100).optional(),
});
export type DocumentFilter = z.infer<typeof DocumentFilter>;
export type FilterKey = keyof DocumentFilter;

export type SearchParams = Record<string, string | string[] | undefined>;

/** Reads the address. A part that makes no sense is left out rather than breaking the page. */
export function readFilter(params: SearchParams): DocumentFilter {
  const filter: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(DocumentFilter.shape)) {
    const value = schema.safeParse(params[key]);
    if (value.success && value.data !== undefined) filter[key] = value.data;
  }
  return filter as DocumentFilter;
}

/** The page's address with these filters, in a fixed order, so equal filters give equal links. */
export function historyHref(filter: DocumentFilter, after?: string): string {
  const query = new URLSearchParams();
  for (const key of Object.keys(DocumentFilter.shape) as FilterKey[])
    if (filter[key]) query.set(key, filter[key]);
  if (after) query.set("after", after);
  const text = query.toString();
  return `/app/history${text && `?${text}`}`;
}
