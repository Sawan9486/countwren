import { FIRMS } from "../../../src/lib/samples/firms.ts";
import { A4, esc, helpers, val, type Template } from "../html.ts";

/** Same courier as S09, but a delivery note: no prices, a signature. */
export const deliveryNote: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { qty } = helpers(sample);
  return {
    paper: A4,
    css: `
      .page{font:400 15px/1.5 "Source Sans 3";color:#14213a;padding:0 56px}
      header{display:flex;justify-content:space-between;align-items:center;padding:36px 0 22px;border-bottom:8px solid #ffd21f}
      .brand b{font:700 34px/1 "Barlow Condensed";color:#12305f}
      .brand small{display:block;margin-top:5px;color:#54627d}
      h1{font:700 36px/1 "Barlow Condensed";color:#12305f}
      .meta{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:18px;margin:30px 0}
      i{display:block;font-style:normal;font-size:12.5px;color:#54627d}
      .meta b{font-size:17px}
      th{background:#12305f;color:#fff;padding:10px;font-size:13px}
      td{padding:14px 10px;border-bottom:1px solid #d7e0ef}
      .note{margin-top:34px;font-size:18px;font-weight:600}
      .sign{margin-top:70px;width:330px;border-top:1.5px solid #14213a;padding-top:8px;position:relative}
      .sign b{position:absolute;left:14px;top:-50px;font:400 34px/1 "Kalam";color:#23356f;transform:rotate(-3deg)}
      .no{position:absolute;left:56px;bottom:52px;color:#54627d}
    `,
    pages: [
      `<header><div class="brand">${val("supplier.name", x.supplier.name!, "b")}<small>Parcels across the Pennines since 1998</small></div><h1>Delivery note</h1></header>
      <section class="meta">
        <div><i>Collected from</i><b>${esc(x.buyer.name!)}</b><br>${esc(FIRMS.pottery.street!)}, Kirkstall, Leeds</div>
        <div><i>Note number</i>${val("invoice_number", x.invoice_number!, "b")}</div>
        <div><i>Date</i>${val("issue_date", x.date_as_printed!, "b")}</div>
      </section>
      <table><tr><th>Service</th><th class="r">Parcels</th></tr>
      ${x.line_items.map((line) => `<tr><td>${esc(line.description)}</td><td class="r">${qty(line.quantity)}</td></tr>`).join("")}</table>
      <p class="note">${esc(render.note!)}</p>
      <div class="sign"><b>${esc(render.signed!)}</b>Signed for the sender: ${esc(render.signed!)}</div>
      <p class="no">This is not an invoice. Prices are on your weekly invoice. VAT no. ${esc(x.supplier.tax_id!)}</p>`,
    ],
  };
};
