import { expect, test } from "vitest";
import { amountInWords } from "../scripts/samples/amount-in-words.ts";

test.each([
  ["11918.00", "Rupees Eleven Thousand Nine Hundred Eighteen Only"],
  ["122168.00", "Rupees One Lakh Twenty-Two Thousand One Hundred Sixty-Eight Only"],
  ["5604.00", "Rupees Five Thousand Six Hundred Four Only"],
  ["10000000.00", "Rupees One Crore Only"],
])("%s", (amount, words) => {
  expect(amountInWords(amount)).toBe(words);
});
