import type { Mark } from "@/components/review/document-page";
import marks from "./marks.json";

/** Where the values are on a sample's pages. For anything else nobody knows, so there are none. */
export const marksOf = (sampleId: string | null): Mark[] =>
  (sampleId && (marks as Record<string, Mark[]>)[sampleId]) || [];
