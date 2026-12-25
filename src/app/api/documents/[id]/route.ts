import { documentRoute } from "@/lib/json-route";
import { editDocument } from "@/lib/review/change";
import { Edit } from "@/lib/review/values";

export const PATCH = documentRoute(Edit, editDocument);
