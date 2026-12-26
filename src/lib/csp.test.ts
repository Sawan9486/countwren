import { expect, test } from "vitest";
import { contentPolicy, staticPolicy } from "./csp";

const rule = (policy: string, name: string) =>
  policy.split("; ").find((part) => part.startsWith(`${name} `));

test("a page of the app talks to this app and, if keys are allowed, to the AI service only", () => {
  const on = contentPolicy("abc", { ownKey: true, dev: false });
  const off = contentPolicy("abc", { ownKey: false, dev: false });
  expect(rule(on, "connect-src")).toBe("connect-src 'self' https://api.anthropic.com");
  expect(rule(off, "connect-src")).toBe("connect-src 'self'");
  expect(rule(on, "script-src")).toContain("'nonce-abc'");
  expect(rule(on, "script-src")).not.toMatch(/unsafe-inline|'unsafe-eval'|https?:/);
});

test("a page that is the same for everybody has no mark, and talks to this app only", () => {
  const policy = staticPolicy(false);
  expect(rule(policy, "connect-src")).toBe("connect-src 'self'");
  // A hash or a mark would switch 'unsafe-inline' off, and the page's own scripts with it.
  expect(rule(policy, "script-src")).toBe("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
  expect(policy).toContain("frame-ancestors 'none'");
});
