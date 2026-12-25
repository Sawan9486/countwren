import type { documentStatus } from "../db/schema.ts";

type Status = (typeof documentStatus.enumValues)[number];

/** Every move a document can make. Anything else is refused. */
const MOVES: Record<Status, readonly Status[]> = {
  uploaded: ["extracting"],
  extracting: ["needs_review", "failed"],
  failed: ["extracting", "needs_review"],
  needs_review: ["ready", "rejected"],
  ready: ["exported", "needs_review"],
  exported: ["needs_review"],
  rejected: ["needs_review"],
};

export const canMove = (from: Status, to: Status): boolean => MOVES[from].includes(to);

/** The states from which a document can move to this one. */
export const before = (to: Status): Status[] =>
  (Object.keys(MOVES) as Status[]).filter((from) => canMove(from, to));
