import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from "@anthropic-ai/sdk";

export type ReadErrorCode =
  | "needs_key"
  | "busy"
  | "timeout"
  | "offline"
  | "unavailable"
  | "bad_key"
  | "bad_model"
  | "bad_request";

/**
 * Why a reading didn't happen. It holds our own code and the service's request number, and never
 * the service's message, because that can repeat a key or a piece of the document.
 */
export class ReadError extends Error {
  override name = "ReadError";
  readonly code: ReadErrorCode;
  readonly requestId: string | null;
  constructor(code: ReadErrorCode, requestId: string | null = null) {
    super(code);
    this.code = code;
    this.requestId = requestId;
  }
}

/** The narrowest kind first: several of these are also APIError. */
export function toReadError(error: unknown): ReadError {
  if (error instanceof ReadError) return error;
  if (error instanceof APIConnectionTimeoutError || error instanceof APIUserAbortError)
    return new ReadError("timeout");
  if (error instanceof APIConnectionError) return new ReadError("offline");
  if (error instanceof APIError) {
    const id = typeof error.requestID === "string" ? error.requestID : null;
    if (error instanceof RateLimitError) return new ReadError("busy", id);
    if (error instanceof AuthenticationError || error instanceof PermissionDeniedError)
      return new ReadError("bad_key", id);
    if (error instanceof NotFoundError) return new ReadError("bad_model", id);
    if (error.status !== undefined && error.status < 500) return new ReadError("bad_request", id);
    return new ReadError("unavailable", id);
  }
  return new ReadError("unavailable");
}
