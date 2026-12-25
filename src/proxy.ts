import { NextResponse, type NextRequest } from "next/server";
import { contentPolicy } from "./lib/csp";

/** Every page from which a key can be used gets a content policy with a fresh mark for its scripts. */
export function proxy(request: NextRequest) {
  const policy = contentPolicy(btoa(crypto.randomUUID()), {
    ownKey: process.env.NEXT_PUBLIC_ALLOW_BYOK === "true",
    dev: process.env.NODE_ENV === "development",
  });
  const headers = new Headers(request.headers);
  // Next.js reads the mark from here and puts it on its own scripts.
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Referrer-Policy", "same-origin");
  return response;
}

// Sign-in too: going on to the app from there keeps the page, and with it the page's policy.
export const config = { matcher: ["/app/:path*", "/login"] };
