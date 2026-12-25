import { documentRoute } from "@/lib/json-route";
import { visitorKey } from "@/lib/limits/ip";
import { OwnKeyResult, saveOwnKeyReading } from "@/lib/reading/read-document";

export const POST = documentRoute(
  OwnKeyResult,
  (user, documentId, result, request) =>
    saveOwnKeyReading({ user, documentId, result, visitor: visitorKey(request.headers) }),
  1024 * 1024,
);
