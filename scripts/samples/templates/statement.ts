import { LETTER, esc, helpers, val, type Template } from "../html.ts";

/** A courier's fortnightly statement: solid band, period strip, dense rows, payment slip. */
export const statement: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { amount, money, qty } = helpers(sample);

  const rows = x.line_items
    .map(
      (line, i) => `<tr>
        <td class="n">${i + 1}</td>
        <td>${esc(line.description)}</td>
        <td class="r">${qty(line.quantity)}</td>
        <td class="r">${amount(line.unit_price)}</td>
        <td class="r">${val(`line_items.${i}.amount`, amount(line.amount))}</td>
      </tr>`,
    )
    .join("");

  return {
    paper: LETTER,
    css: `
      .page{word-spacing:.08em;font:500 15px/1.35 "Archivo Narrow";color:#2a1420}
      header{background:#a3195b;color:#fff;padding:34px 56px 28px;display:flex;justify-content:space-between;align-items:center}
      .logo{display:flex;align-items:center;gap:14px;font-size:35px;font-weight:700;letter-spacing:-.4px;line-height:1}
      .logo small{display:block;font-size:14px;font-weight:500;letter-spacing:.2px;margin-top:6px;color:#ffd6e8}
      .logo svg{flex:none}
      header h1{font-size:24px;font-weight:600;text-align:right}
      .strip{background:#ffe3ef;padding:11px 56px;display:flex;justify-content:space-between;font-weight:600;font-size:16px;color:#7a0f42}
      .meta{display:grid;grid-template-columns:1.5fr 1fr 1fr 1fr;gap:22px;padding:28px 56px 22px}
      .meta b{display:block;font-size:13px;color:#8b6477;font-weight:500;margin-bottom:3px}
      .meta div{font-size:16.5px;font-weight:600}
      .meta small{display:block;font-size:14px;font-weight:500;color:#5e4351;margin-top:2px}
      main{padding:0 56px}
      th{font-size:13px;color:#7a0f42;border-bottom:2px solid #a3195b;padding:7px 8px;font-weight:600}
      td{padding:7.5px 8px;border-bottom:1px solid #f0dbe5;font-variant-numeric:tabular-nums}
      tr:nth-child(even) td{background:#fff7fa}
      .n{color:#a98797;width:34px}
      .sum{margin:16px 0 0 auto;width:300px;font-size:16.5px}
      .sum div{display:flex;justify-content:space-between;padding:6px 10px}
      .sum .due{background:#a3195b;color:#fff;font-weight:700;font-size:20px;padding:10px;margin-top:6px}
      footer{position:absolute;left:56px;right:56px;bottom:40px;border-top:2px dashed #d9a9c0;padding-top:16px;display:flex;justify-content:space-between;color:#5e4351;font-size:14px}
      footer b{color:#2a1420}
    `,
    pages: [
      `<header>
        <div class="logo">
          <svg width="46" height="46" viewBox="0 0 46 46"><g fill="#ffb3d1"><circle cx="15" cy="17" r="9"/><circle cx="31" cy="17" r="9"/><circle cx="23" cy="21" r="5"/></g><path d="M23 44C10 36 9 27 14 22c4-3 8-1 9 3 1-4 5-6 9-3 5 5 4 14-9 22z" fill="#fff"/></svg>
          <div>${val("supplier.name", x.supplier.name!)}<small>${esc(x.supplier.address!)} · EIN ${esc(x.supplier.tax_id!)}</small></div>
        </div>
        <h1>Statement invoice</h1>
      </header>
      <div class="strip"><span>Deliveries for ${esc(render.period!)}</span><span>Account JV-018</span></div>
      <section class="meta">
        <div><b>Bill to</b>${esc(x.buyer.name!)}<small>Austin, TX</small></div>
        <div><b>Invoice no.</b>${val("invoice_number", x.invoice_number!)}</div>
        <div><b>Date</b>${val("issue_date", x.date_as_printed!)}</div>
        <div><b>Due (${esc(x.payment_terms!)})</b>${val("due_date", render.due_as_printed!)}</div>
      </section>
      <main>
        <table>
          <tr><th></th><th>Service</th><th class="r">Runs</th><th class="r">Rate</th><th class="r">Amount</th></tr>
          ${rows}
        </table>
        <div class="sum">
          <div><span>Subtotal</span>${val("subtotal", money(x.subtotal), "b")}</div>
          <div><span>Sales tax</span>${val("tax_total", money(x.tax_total), "b")}</div>
          <div class="due"><span>Total due</span>${val("total", money(x.total))}</div>
        </div>
      </main>
      <footer>
        <div><b>Pay by bank transfer</b><br>Account ${esc(render.bank!)}</div>
        <div><b>Questions about a run?</b><br>${esc(render.email!)}</div>
        <div class="r"><b>Quote with payment</b><br>${esc(x.invoice_number!)}</div>
      </footer>`,
    ],
  };
};
