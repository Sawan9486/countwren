import { z } from "zod";
import { documentRoute } from "@/lib/json-route";
import { chooseClient } from "@/lib/review/change";

export const POST = documentRoute(
  z.strictObject({ clientId: z.uuid().nullable() }),
  (user, id, { clientId }) => chooseClient(user, id, clientId),
);
