import { readFileSync, readdirSync } from "node:fs";
import { formatAmount, formatMoney, formatQuantity } from "../../src/lib/format/money.ts";
import type { Sample } from "./sample.ts";

/** Page size in CSS pixels, at 96 per inch. */
export interface Paper {
  width: number;
  height: number;
}
export interface Rendered {
  paper: Paper;
  css: string;
  /** One entry per page. Text goes through `esc`; values that are read carry `data-f`. */
  pages: string[];
}
export type Template = (sample: Sample) => Rendered;

export const LETTER: Paper = { width: 816, height: 1056 };
export const A4: Paper = { width: 794, height: 1123 };

export function esc(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** A value on the page. Its position is recorded under the field's name. */
export function val(field: string, text: string, tag = "span"): string {
  return `<${tag} data-f="${field}">${esc(text)}</${tag}>`;
}

export function helpers({ extraction: x }: Sample) {
  const currency = x.currency;
  return {
    money: (value: string | null) => (value === null ? "" : formatMoney(value, currency)),
    amount: (value: string | null) => (value === null ? "" : formatAmount(value, currency)),
    qty: (value: string | null) => (value === null ? "" : formatQuantity(value, currency)),
  };
}

const FONTS = new URL("./assets/fonts/", import.meta.url);
const RANGES: Record<string, string> = {
  "latin-ext": "U+0100-02BA, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0",
  devanagari: "U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839",
};

/** Every sample font, embedded, so a render never depends on what is installed. */
export const fontCss: string = readdirSync(FONTS)
  .filter((file) => file.endsWith(".woff2"))
  .sort()
  .map((file) => {
    const [, name, subset, weight] =
      /^(.+?)-(latin-ext|latin|devanagari)-(wght|\d+)-normal\.woff2$/.exec(
        file.replace("noto-sans-devanagari-devanagari", "noto-sans-deva-devanagari"),
      )!;
    const family = name!.replace(
      /(^|-)(\w)/g,
      (_, dash: string, c: string) => `${dash && " "}${c.toUpperCase()}`,
    );
    const data = readFileSync(new URL(file, FONTS)).toString("base64");
    const range = RANGES[subset!];
    return `@font-face{font-family:"${family}";font-weight:${weight === "wght" ? "100 900" : weight};src:url(data:font/woff2;base64,${data}) format("woff2");${range ? `unicode-range:${range};` : ""}}`;
  })
  .join("\n");

export function document({ paper, css, pages }: Rendered): string {
  const { width, height } = paper;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Sample</title><style>
${fontCss}
@page{size:${width}px ${height}px;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact}
body{background:#fff;font-family:"Noto Sans","Noto Sans Deva"}
.page{position:relative;width:${width}px;height:${height}px;overflow:hidden;break-after:page}
.page:last-child{break-after:auto}
table{border-collapse:collapse;width:100%}
th{text-align:left}
.r{text-align:right}
[data-f]{display:inline-block}
${css}
</style><body>${pages.map((page) => `<section class="page">${page}</section>`).join("")}</body></html>`;
}
