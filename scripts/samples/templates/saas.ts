import { LETTER, esc, helpers, val, type Template } from "../html.ts";

/** A software subscription invoice: sparse, one accent, already paid by card. */
export const saas: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { money, qty } = helpers(sample);
  return {
    paper: LETTER,
    css: `
      .page{font:400 14.5px/1.55 "Libre Franklin";color:#1b2430;padding:64px 72px}
      header{display:flex;justify-content:space-between;align-items:flex-start}
      .brand{display:flex;align-items:center;gap:13px;font-weight:700;font-size:21px;letter-spacing:-.4px}
      h1{font-size:15px;font-weight:600;color:#697586}
      .hero{margin:58px 0 44px;display:flex;align-items:center;gap:20px}
      .hero strong{font-size:44px;font-weight:700;letter-spacing:-1.8px;line-height:1}
      .pill{background:#0b8f8a;color:#fff;font-weight:700;font-size:13px;border-radius:30px;padding:6px 16px}
      .meta{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:22px 0;border-top:1px solid #dfe5ec;border-bottom:1px solid #dfe5ec;margin-bottom:26px}
      .meta i{display:block;font-style:normal;font-size:12.5px;color:#697586}
      .meta b{font-weight:600}
      th{font-size:12.5px;color:#697586;font-weight:500;padding:10px 0}
      td{padding:16px 0;border-top:1px solid #dfe5ec}
      .sum{margin:14px 0 0 auto;width:300px}
      .sum div{display:flex;justify-content:space-between;padding:7px 0}
      .sum .t{border-top:1px solid #dfe5ec;font-weight:700}
      .foot{position:absolute;left:72px;right:72px;bottom:52px;font-size:13px;color:#697586;display:flex;justify-content:space-between}
      .stamp{position:absolute;right:64px;top:318px;transform:rotate(-9deg);border:4px solid #c8231f;color:#c8231f;font-weight:800;font-size:22px;padding:10px 18px;border-radius:6px;opacity:.82}
    `,
    pages: [
      `<header>
        <div class="brand"><svg width="38" height="38" viewBox="0 0 38 38"><path d="M19 1 36 10v18L19 37 2 28V10z" fill="#0b8f8a"/><path d="M12 27V14h14M12 20.5h11" stroke="#fff" stroke-width="3.5" fill="none"/></svg>${val("supplier.name", x.supplier.name!)}</div>
        <h1>Invoice</h1>
      </header>
      <div class="hero"><strong>${esc(money(x.total))}</strong><span class="pill">Paid</span></div>
      <section class="meta">
        <div><i>Invoice number</i>${val("invoice_number", x.invoice_number!, "b")}</div>
        <div><i>Date of issue</i>${val("issue_date", x.date_as_printed!, "b")}</div>
        <div><i>Billed to</i><b>${esc(x.buyer.name!)}</b><br>Austin, TX</div>
      </section>
      <table><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr>
      ${x.line_items
        .map(
          (line, i) =>
            `<tr><td>${esc(line.description)}</td><td class="r">${qty(line.quantity)}</td><td class="r">${money(line.unit_price)}</td><td class="r">${val(`line_items.${i}.amount`, money(line.amount))}</td></tr>`,
        )
        .join("")}</table>
      <div class="sum">
        <div><span>Subtotal</span>${val("subtotal", money(x.subtotal))}</div>
        <div><span>Tax</span>${val("tax_total", money(x.tax_total))}</div>
        <div class="t"><span>Total</span>${val("total", money(x.total))}</div>
        <div><span>Amount paid</span>${val("amount_paid", money(x.amount_paid))}</div>
        <div class="t"><span>Amount due</span>${val("amount_due", money(x.amount_due))}</div>
      </div>
      ${render.stamp ? `<div class="stamp">${esc(render.stamp)}</div>` : ""}
      <div class="foot"><span>${esc(x.payment_terms!)}</span><span>${esc(render.footer ?? render.email!)}</span><span>${esc(x.supplier.address!)} · EIN ${esc(x.supplier.tax_id!)}</span></div>`,
    ],
  };
};
