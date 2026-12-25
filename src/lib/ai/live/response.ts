import type Anthropic from "@anthropic-ai/sdk";
import type { ExtractionResponse } from "../adapter.ts";
import type { Usage } from "../pricing.ts";

type Message = Anthropic.Beta.Messages.BetaMessage;

const usageOf = (usage: { [Key in keyof Usage]: number | null }): Usage => ({
  input_tokens: usage.input_tokens ?? 0,
  output_tokens: usage.output_tokens ?? 0,
  cache_read_input_tokens: usage.cache_read_input_tokens ?? 0,
  cache_creation_input_tokens: usage.cache_creation_input_tokens ?? 0,
});

/** Puts the service's answer in the app's own shape. It doesn't judge the content. */
export function toResponse(message: Message, durationMs: number): ExtractionResponse {
  // The main usage covers only the attempt that answered. The list has every attempt.
  const attempts = (message.usage.iterations ?? [])
    .filter((attempt) => attempt.type === "message" || attempt.type === "fallback_message")
    .map((attempt) => ({ model: attempt.model ?? message.model, usage: usageOf(attempt) }));
  const usage = usageOf(message.usage);
  return {
    model: message.model,
    stopReason: message.stop_reason,
    // Thinking and the note that a fallback took over come as blocks of other types.
    output: message.content.flatMap((block) => (block.type === "text" ? block.text : [])).join(""),
    usage,
    attempts: attempts.length > 0 ? attempts : [{ model: message.model, usage }],
    durationMs,
    fixtureId: null,
  };
}
