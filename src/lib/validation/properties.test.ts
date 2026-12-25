import seedrandom from "seedrandom";
import { expect, test } from "vitest";
import { context, goodDocument, line } from "../../../tests/good-document";
import { runAll, type CheckedDocument } from "./index";
import { parseMoney } from "./money";
import { formatMoney } from "../format/money";

/**
 * Random invoices are built in whole pennies with BigInt, so the expected answers don't come from
 * the decimal code that is being tested. Each run uses the same seeds.
 */
const RUNS = 500;

const text = (pennies: bigint) => {
  const digits = (pennies < 0n ? -pennies : pennies).toString().padStart(3, "0");
  return `${pennies < 0n ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
};

function randomInvoice(seed: number) {
  const random = seedrandom(`invoice ${seed}`);
  const int = (low: number, high: number) => BigInt(low + Math.floor(random() * (high - low + 1)));
  const lines = Array.from({ length: Number(int(1, 30)) }, () => {
    const quantity = int(1, 200);
    const price = int(1, 500_000);
    return { quantity, price, amount: quantity * price };
  });
  const subtotal = lines.reduce((sum, item) => sum + item.amount, 0n);
  const rate = [0n, 5n, 18n, 20n][Number(int(0, 3))]!;
  const tax = (subtotal * rate + 50n) / 100n; // half up
  const shipping = random() < 0.4 ? int(0, 20_000) : null;
  const discount = random() < 0.4 ? int(0, Number(subtotal / 10n)) : null;
  const rounding = random() < 0.3 ? int(-99, 99) : null;
  const total = subtotal + tax + (shipping ?? 0n) - (discount ?? 0n) + (rounding ?? 0n);
  const paid = random() < 0.3 ? int(0, Number(total)) : null;
  const optional = (value: bigint | null) => (value === null ? null : text(value));
  const doc = goodDocument({
    line_items: lines.map((item) =>
      line({
        quantity: item.quantity.toString(),
        unit_price: text(item.price),
        amount: text(item.amount),
      }),
    ),
    subtotal: text(subtotal),
    tax_lines: [
      {
        label: `VAT ${rate}%`,
        rate: rate.toString(),
        taxable_amount: text(subtotal),
        amount: text(tax),
      },
    ],
    tax_total: text(tax),
    shipping_total: optional(shipping),
    discount_total: optional(discount),
    rounding_adjustment: optional(rounding),
    total: text(total),
    amount_paid: optional(paid),
    amount_due: text(total - (paid ?? 0n)),
  });
  return { doc, lines, subtotal, tax, total, int };
}

const codes = (doc: CheckedDocument) => runAll(doc, context).map((flag) => flag.code);

test("a correct invoice never gets a flag", () => {
  for (let seed = 0; seed < RUNS; seed++)
    expect(codes(randomInvoice(seed).doc), `seed ${seed}`).toEqual([]);
});

test("a wrong subtotal is always caught, with the exact difference", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { doc, subtotal, int } = randomInvoice(seed);
    const off = int(6, 100_000) * (seed % 2 ? 1n : -1n);
    const flags = runAll({ ...doc, subtotal: text(subtotal + off) }, context);
    const flag = flags.find((each) => each.code === "LINES_SUBTOTAL");
    expect(flag, `seed ${seed}`).toMatchObject({
      expected: text(subtotal),
      found: text(subtotal + off),
    });
  }
});

test("a wrong total is always caught, however small", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { doc, total, int } = randomInvoice(seed);
    const off = int(2, 500) * (seed % 2 ? 1n : -1n);
    expect(codes({ ...doc, total: text(total + off) }), `seed ${seed}`).toContain("GRAND_TOTAL");
  }
});

test("a wrong line is always caught, and named", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { doc, lines, int } = randomInvoice(seed);
    const at = Number(int(0, lines.length - 1));
    const line_items = doc.line_items.map((item, i) =>
      i === at ? { ...item, amount: text(lines[at]!.amount + int(2, 9_999)) } : item,
    );
    const flag = runAll({ ...doc, line_items }, context).find(
      (each) => each.code === "LINE_AMOUNT",
    );
    expect(flag?.fields, `seed ${seed}`).toEqual([`line_items.${at}.amount`]);
  }
});

test("the order of the lines makes no difference", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { doc } = randomInvoice(seed);
    expect(codes({ ...doc, line_items: doc.line_items.toReversed() })).toEqual([]);
  }
});

test("tax-inclusive prices: the tax inside a gross total", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { lines, int } = randomInvoice(seed);
    const gross = lines.reduce((sum, item) => sum + item.amount, 0n);
    const rate = [5n, 18n, 20n][Number(int(0, 2))]!;
    const divisor = 100n + rate;
    const tax = (gross * rate * 2n + divisor) / (divisor * 2n); // half up
    const doc = (amount: bigint) =>
      goodDocument({
        amounts_include_tax: true,
        subtotal: null,
        line_items: lines.map((item) =>
          line({ quantity: null, unit_price: null, amount: text(item.amount) }),
        ),
        tax_lines: [
          { label: "VAT", rate: rate.toString(), taxable_amount: null, amount: text(amount) },
        ],
        tax_total: text(amount),
        total: text(gross),
        amount_due: text(gross),
      });
    expect(codes(doc(tax)), `seed ${seed}`).toEqual([]);
    expect(codes(doc(tax + 2n)), `seed ${seed}`).toEqual(["TAX_BREAKDOWN"]);
  }
});

test("an amount survives being shown and typed back in", () => {
  for (let seed = 0; seed < RUNS; seed++) {
    const { total } = randomInvoice(seed);
    for (const currency of ["GBP", "USD", "INR"])
      expect(parseMoney(formatMoney(text(total), currency))).toEqual({
        ok: true,
        value: text(total),
      });
  }
});
