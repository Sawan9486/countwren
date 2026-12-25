import { expect, test } from "vitest";
import { contentPolicy } from "./csp";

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
