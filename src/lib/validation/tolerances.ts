/** Every tolerance in one place. Decimal strings, in the document's currency unless noted. */
export const TOLERANCE = {
  /** One line, one tax line, the tax total, the grand total, the amount due. */
  amount: "0.01",
  /** The sum of lines may be off by 0.01 for each line, up to this much. */
  linesMax: "0.05",
  /** A rounding adjustment above this is unusual. */
  rounding: "1.00",
  /** Fields read with less confidence than this need a look. */
  confidence: 0.8,
  oldYears: 2,
  dueDays: 180,
} as const;
