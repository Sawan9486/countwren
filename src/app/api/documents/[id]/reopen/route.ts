import { z } from "zod";
import { documentRoute } from "@/lib/json-route";
import { reopenDocument } from "@/lib/review/change";

export const POST = documentRoute(z.strictObject({}), (user, id) => reopenDocument(user, id));
