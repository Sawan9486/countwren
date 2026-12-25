import type { AiMode } from "./mode.ts";
import type { Usage } from "./pricing.ts";

export { selectMode, type AiMode } from "./mode.ts";

export interface ReadInput {
  document: { id: string; sha256: string; filename: string; mime: string; pageCount: number };
  /** ISO date in the workspace's timezone. */
  today: string;
  /** Gives the file as it should be read: photos upright and scaled down. */
  loadFile: () => Promise<Uint8Array>;
}

/** What came back, before anything has been checked. */
export interface ExtractionResponse {
  /** The model that wrote the answer. */
  model: string;
  stopReason: string | null;
  /** Text or data exactly as received. Only handle-response.ts may look inside. */
  output: unknown;
  usage: Usage;
  /** Every attempt that is billed, when a fallback model took over. */
  attempts: { model: string; usage: Usage }[];
  durationMs: number;
  fixtureId: string | null;
}

/** The one way to read a document. The rest of the app doesn't know which kind it is talking to. */
export interface ExtractionAdapter {
  readonly mode: AiMode;
  /** False when this document can't be read in this mode, so nothing is started. */
  canRead(input: Pick<ReadInput, "document">): boolean;
  extractDocument(input: ReadInput): Promise<ExtractionResponse>;
}
