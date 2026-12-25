import { expect, test } from "vitest";
import { hashPassword, verifyPassword } from "./password";

test("a password verifies against its own hash only", async () => {
  const hash = await hashPassword("open-the-demo");
  expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  expect(await verifyPassword({ password: "open-the-demo", hash })).toBe(true);
  expect(await verifyPassword({ password: "open-the-dem0", hash })).toBe(false);
  expect(await verifyPassword({ password: "open-the-demo", hash: "" })).toBe(false);
});

test("the same password never gives the same hash", async () => {
  expect(await hashPassword("a password")).not.toBe(await hashPassword("a password"));
});

test("reads a hash made by the reference implementation", async () => {
  // From the reference argon2 test suite: "password", salt "somesalt", t=2, m=65536, p=1.
  const hash =
    "$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc";
  expect(await verifyPassword({ password: "password", hash })).toBe(true);
  expect(await verifyPassword({ password: "Password", hash })).toBe(false);
});
