import { z } from "zod";
import { Extraction } from "./extraction-schema.ts";

type Node = { [key: string]: unknown };

/**
 * The JSON Schema that is sent. The service allows at most 16 fields that can be text or null, and
 * a document has 29, so on the wire every field is plain text and "" means "not on the document".
 * handle-response.ts turns "" back into null. Size limits aren't supported there and are checked
 * afterwards as well.
 */
export function wireSchema(): Node {
  return simplify(z.toJSONSchema(Extraction, { target: "draft-2020-12" }) as Node);
}

function simplify(node: Node): Node {
  if (Array.isArray(node.anyOf)) return { type: "string" };
  if (node.enum) return { type: "string", enum: node.enum };
  if (node.type === "array") return { type: "array", items: simplify(node.items as Node) };
  if (node.type !== "object") return { type: node.type };
  const properties = Object.entries(node.properties as Record<string, Node>);
  return {
    type: "object",
    properties: Object.fromEntries(properties.map(([name, child]) => [name, simplify(child)])),
    required: properties.map(([name]) => name),
    additionalProperties: false,
  };
}
