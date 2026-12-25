import Anthropic from "@anthropic-ai/sdk";

type Beta = Anthropic.Beta.Messages.BetaMessage;
type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** The one call the app makes. Tests pass their own. */
export interface MessagesClient {
  create(params: Params, options?: { signal?: AbortSignal }): Promise<Beta>;
}

export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Another model answers when the first one declines or is unavailable. */
export function createClient(
  apiKey: string,
  { inBrowser = false }: { inBrowser?: boolean } = {},
): MessagesClient {
  const sdk = new Anthropic({
    apiKey,
    // Not left to the environment. A key passed here already keeps it from looking for others.
    baseURL: "https://api.anthropic.com",
    timeout: 90_000,
    maxRetries: 1,
    // At "debug" the library would log whole documents, and an environment variable can set that.
    logLevel: "off",
    // Only ever with the visitor's own key, in their own tab.
    dangerouslyAllowBrowser: inBrowser,
  });
  return {
    create: (params, options) =>
      sdk.beta.messages.create(
        { ...params, betas: [FALLBACK_BETA], fallbacks: "default" },
        options,
      ),
  };
}
