import { LETTER, esc, helpers, val, type Template } from "../html.ts";

const FLOWERS = {
  rowsPerPage: [14, 10],
  logo: `<svg width="54" height="54" viewBox="0 0 54 54"><g fill="none" stroke="#8d2f63" stroke-width="2.5"><circle cx="27" cy="20" r="6"/><path d="M27 14c-3-9 9-12 8-3 8-3 12 8 3 9 6 7-4 13-8 6-1 9-12 7-9-1-9 2-12-9-3-10-5-7 5-13 9-1z"/><path d="M27 29v23M27 44c-7 0-11-4-12-9 7 0 11 3 12 9zM27 40c6 0 10-3 11-8-6 0-10 3-11 8z" stroke="#3c7a4e"/></g></svg>`,
  css: `
    .page{font:400 14px/1.45 "Work Sans";color:#2b2230}
    .brand b{font:700 25px/1.15 "Playfair Display";color:#8d2f63}
    h1{font:700 46px/1 "Playfair Display";color:#2b2230}
    th{color:#8d2f63;border-bottom:1.5px solid #8d2f63}
    td{border-bottom:1px solid #efe3ea}
    .due{color:#8d2f63;border-top:1.5px solid #8d2f63}
  `,
};
const PACKAGING = {
  rowsPerPage: [20],
  logo: `<svg width="50" height="50" viewBox="0 0 50 50"><path d="M6 46C8 28 12 16 20 4M18 46c0-16 3-28 10-38M31 46c-1-14 2-24 8-32M43 46c-1-8 0-14 3-20" stroke="#3f8f3a" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`,
  css: `
    .page{font:400 14.5px/1.5 "Work Sans";color:#17261a}
    .page::before{content:"";position:absolute;inset:0 0 auto;height:14px;background:#3f8f3a}
    .brand b{font:700 24px/1.1 "Work Sans";letter-spacing:-.5px}
    h1{font:300 58px/1 "Work Sans";letter-spacing:-2.5px;color:#3f8f3a}
    th{color:#5d6f60;border-bottom:1px solid #17261a}
    td{border-bottom:1px solid #e0eadf;padding-top:14px!important;padding-bottom:14px!important}
    .due{background:#e7f4e4;border-radius:6px}
  `,
};
const SIGNS = {
  rowsPerPage: [20],
  logo: `<svg width="60" height="52" viewBox="0 0 60 52"><rect x="2" y="2" width="56" height="34" rx="5" fill="#fff"/><path d="M12 36v14M48 36v14" stroke="#fff" stroke-width="4"/><path d="M14 10v18M25 10v18M14 19h11M34 10v18M34 11.5h7a4.5 4.5 0 0 1 0 9h-7" stroke="#0b6e78" stroke-width="4" fill="none"/></svg>`,
  css: `
    .page{font:400 15px/1.5 "Work Sans";color:#10282b}
    header{background:#0b6e78;color:#fff;margin:-56px -60px 0;padding:40px 60px}
    .brand b{font:700 32px/1.1 "Oswald"}
    .brand small{color:#c5ecef!important}
    h1{font:600 38px/1 "Oswald";color:#ffe27a}
    th{font:600 13px/1.4 "Oswald";color:#0b6e78;border-bottom:3px solid #0b6e78}
    td{border-bottom:1px solid #d5e6e7;padding-top:15px!important;padding-bottom:15px!important}
    .due{background:#0b6e78;color:#fff}
  `,
};
const THEMES: Record<string, typeof FLOWERS> = {
  flowers: FLOWERS,
  packaging: PACKAGING,
  signs: SIGNS,
};

/** US invoices: a big word, a light table, totals on the right, and more than one page if needed. */
export const modernMinimal: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { amount, money, qty } = helpers(sample);
  const theme = THEMES[sample.firm]!;

  let start = 0;
  const chunks = theme.rowsPerPage
    .map((size) => {
      const chunk = x.line_items
        .slice(start, start + size)
        .map((line, i) => ({ line, i: start + i }));
      start += size;
      return chunk;
    })
    .filter((chunk) => chunk.length > 0);
  const [taxLine] = x.tax_lines;
  const row = (label: string, field: string, value: string | null, tag = "div", cls = "") =>
    value === null
      ? ""
      : `<${tag} class="${cls}"><span>${esc(label)}</span>${val(field, money(value))}</${tag}>`;

  return {
    paper: LETTER,
    css: `
      .page{padding:56px 60px}
      header{display:flex;justify-content:space-between;align-items:center}
      .brand{display:flex;gap:16px;align-items:center}
      .brand small{display:block;margin-top:4px;color:#6b7470;font-size:13px}
      .meta{display:flex;gap:28px;margin:36px 0 30px}
      .meta div:first-child{flex:1}
      .meta i{display:block;font-style:normal;font-size:12px;color:#6b7470;margin-bottom:3px}
      .meta b{font-weight:600;white-space:nowrap}
      table{table-layout:fixed}th:nth-child(2){width:80px}th:nth-child(3){width:135px}th:nth-child(4){width:120px}
      th{font-size:12.5px;font-weight:600;padding:8px 6px}
      td{padding:9.5px 6px;font-variant-numeric:tabular-nums}
      .sum{margin:24px 0 0 auto;width:320px}
      .sum div{display:flex;justify-content:space-between;padding:7px 12px}
      .due{font-weight:700;font-size:20px;padding:12px!important;margin-top:6px}
      .foot{position:absolute;left:60px;right:60px;bottom:42px;display:flex;justify-content:space-between;color:#6b7470;font-size:13px}
      ${theme.css}
    `,
    pages: chunks.map((chunk, page) => {
      const last = page === chunks.length - 1;
      return `<header>
        <div class="brand">${theme.logo}<div>${page === 0 ? val("supplier.name", x.supplier.name!, "b") : `<b>${esc(x.supplier.name!)}</b>`}<small>${esc(x.supplier.address!)}${x.supplier.tax_id ? ` · EIN ${esc(x.supplier.tax_id)}` : ""}</small></div></div>
        <h1>Invoice</h1>
      </header>
      <section class="meta">
        <div><i>Bill to</i><b>${esc(x.buyer.name!)}</b><br>Austin, TX</div>
        <div><i>Invoice no.</i>${page === 0 ? val("invoice_number", x.invoice_number!, "b") : `<b>${esc(x.invoice_number!)}</b>`}</div>
        <div><i>Date</i>${page === 0 ? val("issue_date", x.date_as_printed!, "b") : `<b>${esc(x.date_as_printed!)}</b>`}</div>
        ${render.due_as_printed ? `<div><i>Due</i>${page === 0 ? val("due_date", render.due_as_printed, "b") : `<b>${esc(render.due_as_printed)}</b>`}</div>` : ""}
        <div><i>Terms</i><b>${esc(x.payment_terms!)}</b></div>
      </section>
      <table><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr>
      ${chunk
        .map(
          ({
            line,
            i,
          }) => `<tr><td>${esc(line.description)}</td><td class="r">${qty(line.quantity)}</td>
          <td class="r">${amount(line.unit_price)}</td>
          <td class="r">${val(`line_items.${i}.amount`, amount(line.amount))}</td></tr>`,
        )
        .join("")}</table>
      ${
        last
          ? `<div class="sum">
          ${row("Subtotal", "subtotal", x.subtotal)}
          ${row(taxLine!.label, "tax_total", x.tax_total)}
          ${row("Shipping", "shipping_total", x.shipping_total)}
          ${x.amount_paid ? row("Total", "total", x.total) + row("Deposit paid", "amount_paid", x.amount_paid) + row("Balance due", "amount_due", x.amount_due, "div", "due") : row("Total", "total", x.total, "div", "due")}
        </div>`
          : ""
      }
      <div class="foot"><span>${last ? esc(render.note!) : "Continued on the next page"}</span><span>${esc(render.email!)}</span>${chunks.length > 1 ? `<span>Page ${page + 1} of ${chunks.length}</span>` : ""}</div>`;
    }),
  };
};
