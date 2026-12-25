import { FIRMS } from "../../../src/lib/samples/firms.ts";
import { A4, esc, helpers, val, type Template } from "../html.ts";

interface Theme {
  css: string;
  mark: string;
  tagline: string;
}

const STATIONER: Theme = {
  tagline: "Stationers and packaging merchants, York",
  mark: `<svg width="52" height="52" viewBox="0 0 52 52"><rect width="52" height="52" fill="#14523b"/><path d="M12 12v28M22 12v28M12 26h10M30 12v28M30 12h11M30 25h9" stroke="#fff" stroke-width="3.5" fill="none"/></svg>`,
  css: `
    .page{font:400 14.5px/1.5 "Source Sans 3";color:#1d2a25;padding:58px 62px}
    .brand b{font:700 27px/1.1 "Source Serif 4";color:#14523b}
    h1{font:600 30px/1 "Source Serif 4";color:#14523b}
    header{border-bottom:3px double #14523b;padding-bottom:22px}
    th{border-bottom:1.5px solid #14523b;color:#14523b}
    td{border-bottom:1px solid #d5ded9}
    .total{border-top:3px double #14523b}
  `,
};

const PARCELS: Theme = {
  tagline: "Parcels across the Pennines since 1998",
  mark: `<svg width="58" height="44" viewBox="0 0 58 44"><path d="M2 8h34v24H2zM36 16h11l9 9v7H36z" fill="#ffd21f"/><circle cx="14" cy="35" r="6" fill="#fff"/><circle cx="45" cy="35" r="6" fill="#fff"/></svg>`,
  css: `
    .page{font:400 14.5px/1.5 "Source Sans 3";color:#14213a;padding:0 56px}
    header{background:#12305f;color:#fff;margin:0 -56px;padding:32px 56px;border-bottom:8px solid #ffd21f}
    .brand b{font:700 34px/1 "Barlow Condensed";letter-spacing:.3px}
    .brand small{color:#c9d8f3}
    h1{font:600 30px/1 "Barlow Condensed"}
    .meta{background:#eef3fb;margin-top:28px;padding:16px 18px}
    th{background:#12305f;color:#fff}
    td{border-bottom:1px solid #d7e0ef}
    .total{background:#ffd21f}
  `,
};

const CLAY: Theme = {
  tagline: "Clays, glazes and kiln furniture",
  mark: `<svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="28" fill="#b4512d"/><path d="M19 15h18M21 15c0 7-7 9-7 17 0 7 6 11 14 11s14-4 14-11c0-8-7-10-7-17" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  css: `
    .page{font:400 14px/1.55 "Bitter";color:#3a231a;padding:52px 64px}
    header{flex-direction:column;align-items:center;text-align:center;gap:16px}
    .brand{flex-direction:column;gap:10px;text-align:center}
    .brand b{font:700 29px/1.1 "Bitter";color:#b4512d}
    h1{font:600 18px/1 "Bitter";background:#b4512d;color:#fff;padding:9px 22px;border-radius:30px}
    th{border-bottom:2px solid #b4512d;color:#8c3c1f}
    td{border-bottom:1px dotted #cfa492}
    .total{border-top:2px solid #b4512d;color:#8c3c1f}
    .vat{background:#fbf1ec}
  `,
};

const ELECTRICIAN: Theme = {
  tagline: "Domestic and workshop electrics",
  mark: `<svg width="50" height="50" viewBox="0 0 50 50"><rect width="50" height="50" rx="8" fill="#f7e017"/><path d="M28 6 13 28h10l-3 16 17-23H26z" fill="#17181c"/></svg>`,
  css: `
    .page{font:400 13.5px/1.55 "Rubik";color:#17181c;padding:54px 54px 54px 100px}
    .page::before{content:"";position:absolute;left:0;top:0;bottom:0;width:46px;background:#17181c}
    .page::after{content:"";position:absolute;left:46px;top:0;bottom:0;width:7px;background:#f7e017}
    .brand b{font:700 25px/1.1 "Rubik"}
    h1{font:500 22px/1 "Rubik"}
    .meta{border:1.5px solid #17181c;border-radius:8px;padding:15px 18px}
    th{background:#17181c;color:#fff}
    td{border-bottom:1px solid #dcdce0}
    .total{background:#17181c;color:#fff}
  `,
};

const THEMES: Record<string, Theme> = {
  stationer: STATIONER,
  parcels: PARCELS,
  clay: CLAY,
  electrician: ELECTRICIAN,
};

/** A UK VAT invoice. The parts are the same by law; each firm arranges and prints them its own way. */
export const classicTable: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { amount, money, qty } = helpers(sample);
  const theme = THEMES[sample.firm]!;
  const rows = x.line_items
    .map(
      (line, i) => `<tr>
      <td>${esc(line.description)}</td><td class="r">${qty(line.quantity)}</td>
      <td class="r">${amount(line.unit_price)}</td><td class="r">${esc(line.tax_rate!)}%</td>
      <td class="r">${val(`line_items.${i}.amount`, amount(line.amount))}</td></tr>`,
    )
    .join("");
  const vat = x.tax_lines
    .map(
      (line) =>
        `<tr><td>${esc(line.rate!)}%</td><td class="r">${amount(line.taxable_amount)}</td><td class="r">${amount(line.amount)}</td></tr>`,
    )
    .join("");
  return {
    paper: A4,
    css: `
      header{display:flex;justify-content:space-between;align-items:center}
      .brand{display:flex;gap:16px;align-items:center}
      .brand small{display:block;font-size:13px;margin-top:5px}
      .meta{display:grid;grid-template-columns:1.4fr .9fr 1fr 1fr;gap:16px;margin:26px 0 30px}
      .meta i,.foot i{display:block;font-style:normal;font-size:12px;opacity:.72}
      .meta b{font-weight:600;white-space:nowrap}
      th{font-size:12.5px;padding:9px 8px;font-weight:600}
      td{padding:11px 8px;font-variant-numeric:tabular-nums}
      .below{display:flex;justify-content:space-between;align-items:flex-start;margin-top:28px}
      .vat{width:270px;font-size:13px}.vat td,.vat th{padding:6px 8px}
      .sum{width:270px}
      .sum div{display:flex;justify-content:space-between;padding:7px 10px}
      .total{font-weight:700;font-size:19px;margin-top:5px;padding-top:11px!important;padding-bottom:11px!important}
      .foot{position:absolute;left:62px;right:62px;bottom:52px;display:flex;justify-content:space-between;font-size:13px}
      .tiny{position:absolute;left:62px;bottom:24px;font-size:8px;color:#a9a9a9}
      ${sample.id === "S12" ? ".foot{left:100px}" : ""}
      ${theme.css}
    `,
    pages: [
      `<header>
        <div class="brand">${theme.mark}<div>${val("supplier.name", x.supplier.name!, "b")}<small>${esc(theme.tagline)}</small></div></div>
        <h1>VAT invoice</h1>
      </header>
      <section class="meta">
        <div><i>Invoice to</i><b>${esc(x.buyer.name!)}</b><br>${esc(FIRMS.pottery.street!)}<br>Kirkstall, Leeds</div>
        <div><i>Invoice number</i>${val("invoice_number", x.invoice_number!, "b")}</div>
        <div><i>Invoice date</i>${val("issue_date", x.date_as_printed!, "b")}</div>
        <div><i>Due date</i>${val("due_date", render.due_as_printed!, "b")}</div>
      </section>
      <table><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">VAT</th><th class="r">Amount (£)</th></tr>${rows}</table>
      <div class="below">
        <table class="vat"><tr><th>VAT rate</th><th class="r">Net</th><th class="r">VAT</th></tr>${vat}</table>
        <div class="sum">
          <div><span>Subtotal</span>${val("subtotal", money(x.subtotal))}</div>
          <div><span>VAT</span>${val("tax_total", money(x.tax_total))}</div>
          <div class="total"><span>Total</span>${val("total", money(x.total))}</div>
        </div>
      </div>
      <div class="foot">
        <div><i>Terms</i>${esc(x.payment_terms!)}</div>
        <div><i>Pay by bank transfer</i>Account ${esc(render.bank!)}</div>
        <div><i>VAT registration</i>${esc(x.supplier.tax_id!)}</div>
        <div><i>Questions</i>${esc(render.email!)}</div>
      </div>
      ${render.hidden ? `<p class="tiny">${esc(render.hidden)}</p>` : ""}`,
    ],
  };
};
