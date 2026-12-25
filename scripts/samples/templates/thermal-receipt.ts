import { esc, helpers, val, type Template } from "../html.ts";

const SHOPS: Record<string, { head: string; foot: string; css: string; height: number }> = {
  hardware: {
    head: `<p>Nails, paint, lumber, advice</p>`,
    foot: `<p>Returns within 30 days with receipt</p><p>Come back soon</p>`,
    height: 640,
    css: `.page{font:400 13.5px/1.5 "Courier Prime"} .shop{font-size:21px}`,
  },
  cafe: {
    head: `<svg width="58" height="40" viewBox="0 0 58 40"><path d="M8 14h34v12a12 12 0 0 1-12 12H20A12 12 0 0 1 8 26zM42 17h5a6 6 0 0 1 0 13h-6M4 9h42M20 9V4h10v5" stroke="#222" stroke-width="3" fill="none"/></svg>`,
    foot: `<p>Thanks. Mind the step.</p>`,
    height: 600,
    css: `.page{font:400 14px/1.5 "Courier Prime"} .shop{font:700 25px/1.2 "Bitter"}`,
  },
  tiffin: {
    head: `<p>Home-style office lunches</p>`,
    foot: `<p>धन्यवाद / Thank you</p>`,
    height: 620,
    css: `.page{font:500 13px/1.55 "Noto Sans","Noto Sans Deva"} .shop{font:700 26px/1.2 "Barlow Condensed"} .dots{border-top-style:dashed}`,
  },
};

/** An 80 mm till receipt. It becomes a photo in photo.ts. */
export const thermalReceipt: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { amount, money, qty } = helpers(sample);
  const shop = SHOPS[sample.firm]!;
  const taxIdLabel = x.supplier.country === "IN" ? "GSTIN" : "VAT no.";
  return {
    paper: { width: 302, height: shop.height },
    css: `
      .page{padding:22px 18px;color:#26262a;background:#fcfcfa}
      .c{text-align:center}
      .shop{font-weight:700;margin:4px 0}
      .dots{border-top:2px dotted #55555a;margin:11px 0}
      .row{display:flex;justify-content:space-between;gap:10px}
      .item small{display:block;font-size:.92em;padding-left:10px}
      .big{font-size:1.45em;font-weight:700;margin:3px 0}
      ${shop.css}
    `,
    pages: [
      `<div class="c">${shop.head.startsWith("<svg") ? shop.head : ""}<div class="shop">${val("supplier.name", x.supplier.name!)}</div>
        ${shop.head.startsWith("<svg") ? "" : shop.head}<p>${esc(x.supplier.address!)}</p>
        ${x.supplier.tax_id ? `<p>${taxIdLabel} ${esc(x.supplier.tax_id)}</p>` : ""}</div>
      <div class="dots"></div>
      <div class="row"><span>${x.supplier.country === "IN" ? "Bill" : "Receipt"} ${val("invoice_number", (x.supplier.country === "GB" ? "#" : "") + x.invoice_number!)}</span></div>
      <div class="row">${val("issue_date", x.date_as_printed!)}<span id="time">${esc(render.time!)}</span></div>
      ${x.buyer.name ? `<div>To: ${esc(x.buyer.name)}<br>GSTIN ${esc(x.buyer.tax_id!)}</div>` : ""}
      <div class="dots"></div>
      ${x.line_items
        .map(
          (line, i) =>
            `<div class="item"><div class="row"><span>${esc(line.description)}</span>${val(`line_items.${i}.amount`, amount(line.amount))}</div><small>${qty(line.quantity)} x ${amount(line.unit_price)}</small></div>`,
        )
        .join("")}
      <div class="dots"></div>
      ${x.subtotal ? `<div class="row"><span>Subtotal</span>${val("subtotal", amount(x.subtotal))}</div>` : ""}
      ${x.amounts_include_tax ? "" : x.tax_lines.map((line) => `<div class="row"><span>${esc(line.label)}</span><span>${amount(line.amount)}</span></div>`).join("")}
      <div class="row big"><span>TOTAL</span>${val("total", money(x.total))}</div>
      ${x.amounts_include_tax ? `<div class="row"><span>VAT 20% included:</span>${val("tax_total", amount(x.tax_total))}</div>` : ""}
      <div class="row"><span>Paid</span><span>${esc(x.payment_terms!)}</span></div>
      <div class="dots"></div>
      <div class="c">${shop.foot}</div>`,
    ],
  };
};
