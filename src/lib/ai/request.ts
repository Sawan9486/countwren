import { SYSTEM_PROMPT } from "./prompt.ts";
import {
  fillTemplate,
  type Params,
  type RequestInput,
  type RequestTemplate,
} from "./request-message.ts";
import schema from "./wire-schema.json" with { type: "json" };

export { promptFilename, type RequestInput } from "./request-message.ts";

/** Byte for byte the same between requests, so the service can reuse what it has read before. */
export const requestTemplate = (model: string): RequestTemplate => ({
  model,
  max_tokens: 16_000,
  thinking: { type: "adaptive" },
  output_config: { effort: "medium", format: { type: "json_schema", schema } },
  system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
});

/** The whole request for one document. */
export const buildRequest = ({ model, ...document }: RequestInput): Params =>
  fillTemplate(requestTemplate(model), document);
