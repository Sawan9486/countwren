import { z } from "zod";
import { rejectReason } from "@/lib/db/schema";
import { documentRoute } from "@/lib/json-route";
import { rejectDocument } from "@/lib/review/change";

const Body = z.strictObject({
  reason: z.enum(rejectReason.enumValues),
  note: z.string().trim().max(300).optional(),
});

export const POST = documentRoute(Body, (user, id, { reason, note }) =>
  rejectDocument(user, id, reason, note || undefined),
);
