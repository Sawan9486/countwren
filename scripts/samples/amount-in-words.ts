const ONES =
  "Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen".split(
    " ",
  );
const TENS = "- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety".split(" ");

function belowHundred(n: number): string {
  if (n < 20) return ONES[n]!;
  return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : "");
}

/** Whole rupees in Indian numbering: crore, lakh, thousand, hundred. */
export function amountInWords(amount: string): string {
  const [rupees = "0", paise = "00"] = amount.split(".");
  let rest = Number(rupees);
  if (!Number.isSafeInteger(rest) || Number(paise) !== 0)
    throw new Error(`Only whole rupees are printed in words: ${amount}`);
  if (rest === 0) return "Rupees Zero Only";
  const words: string[] = [];
  for (const [size, name] of [
    [10_000_000, "Crore"],
    [100_000, "Lakh"],
    [1000, "Thousand"],
    [100, "Hundred"],
  ] as const) {
    const count = Math.floor(rest / size);
    if (count > 99) throw new Error(`Too large for words: ${amount}`);
    if (count > 0) words.push(belowHundred(count), name);
    rest %= size;
  }
  if (rest > 0) words.push(belowHundred(rest));
  return `Rupees ${words.join(" ")} Only`;
}
