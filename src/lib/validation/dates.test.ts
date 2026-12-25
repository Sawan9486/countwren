import { describe, expect, test } from "vitest";
import { addDays, addYears, daysBetween, isIsoDate, parseDate, todayIn } from "./dates";

const ok = (iso: string) => ({ kind: "ok", iso });

describe("parseDate", () => {
  test.each([
    ["04/11/2026", "IN", "2026-11-04"],
    ["04/11/2026", "GB", "2026-11-04"],
    ["11/04/2026", "US", "2026-11-04"],
    ["06-11-2026", "IN", "2026-11-06"],
    ["13/11/26", null, "2026-11-13"],
    ["11/13/2026", null, "2026-11-13"],
    ["05/05/2026", null, "2026-05-05"],
    ["4 Nov 2026", null, "2026-11-04"],
    ["04-Nov-26", null, "2026-11-04"],
    ["1st November 2026", null, "2026-11-01"],
    ["Nov 4, 2026", null, "2026-11-04"],
    ["2026-11-04", "US", "2026-11-04"],
  ])("%s in %s", (text, country, iso) => {
    expect(parseDate(text, country)).toEqual(ok(iso));
  });

  test("asks when both readings are real and the country is unknown", () => {
    expect(parseDate("04/11/2026")).toEqual({
      kind: "ambiguous",
      options: ["2026-11-04", "2026-04-11"],
    });
  });

  test("the country never turns an impossible date into a wrong one", () => {
    // Month 13 doesn't exist, so a US reading isn't possible.
    expect(parseDate("13/11/2026", "US")).toEqual(ok("2026-11-13"));
  });

  test.each(["", "31/02/2026", "2026-02-30", "4 Foo 2026", "11/2026", "tomorrow", "4/11-2026"])(
    "refuses %j",
    (text) => {
      expect(parseDate(text, "GB")).toEqual({ kind: "invalid" });
    },
  );
});

test("calendar helpers", () => {
  expect(isIsoDate("2028-02-29")).toBe(true);
  expect(isIsoDate("2026-02-29")).toBe(false);
  expect(isIsoDate("04/11/2026")).toBe(false);
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addYears("2028-02-29", -2)).toBe("2026-02-28");
  expect(daysBetween("2026-11-18", "2026-11-04")).toBe(-14);
});

test("today follows the workspace timezone", () => {
  const lateUtc = new Date("2026-11-04T20:00:00Z");
  expect(todayIn("Europe/London", lateUtc)).toBe("2026-11-04");
  expect(todayIn("Asia/Kolkata", lateUtc)).toBe("2026-11-05");
});
