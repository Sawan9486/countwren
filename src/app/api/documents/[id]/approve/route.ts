import { z } from "zod";
import { documentRoute } from "@/lib/json-route";
import { approveDocument } from "@/lib/review/change";

const Body = z.strictObject({ overrideNote: z.string().trim().min(5).max(300).optional() });

export const POST = documentRoute(Body, (user, id, { overrideNote }) =>
  approveDocument(user, id, overrideNote),
);
