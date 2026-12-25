import type Anthropic from "@anthropic-ai/sdk";

export interface RequestInput {
  model: string;
  filename: string;
  /** ISO date. */
  today: string;
  file: { mime: string; base64: string };
}

export type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
/** The part of a request that is the same for every document. */
export type RequestTemplate = Omit<Params, "messages">;
type Block = Anthropic.Beta.Messages.BetaContentBlockParam;
const IMAGES = ["image/jpeg", "image/png", "image/webp"] as const;

/** A file name comes from a stranger, so only harmless characters reach the prompt. */
export const promptFilename = (name: string): string =>
  name.replace(/[^\w.\- ]/g, "_").slice(0, 80);

/** Puts one document into the fixed part. The browser uses this too, so it brings no prompt along. */
export function fillTemplate(
  template: RequestTemplate,
  { filename, today, file }: Omit<RequestInput, "model">,
): Params {
  return {
    ...template,
    messages: [
      {
        role: "user",
        content: [
          fileBlock(file),
          {
            type: "text",
            text: `Extract this document. Uploaded file name: ${promptFilename(filename)}. Today is ${today}.`,
          },
        ],
      },
    ],
  };
}

function fileBlock({ mime, base64: data }: RequestInput["file"]): Block {
  if (mime === "application/pdf")
    return { type: "document", source: { type: "base64", media_type: mime, data } };
  const media_type = IMAGES.find((known) => known === mime);
  if (!media_type) throw new Error("This type of file can't be sent");
  return { type: "image", source: { type: "base64", media_type, data } };
}
