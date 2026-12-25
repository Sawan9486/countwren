import { amountInWords } from "../amount-in-words.ts";
import { A4, esc, helpers, val, type Template } from "../html.ts";

const THEMES: Record<string, { tagline: string; css: string }> = {
  printer: {
    tagline: "Offset, digital and flex printing",
    css: `
      .page{color:#221a10}
      header{background:#f6a417;margin:0 -44px;padding:26px 44px}
      .brand b{font:700 32px/1.1 "Rubik"}
      .title{background:#221a10;color:#fff}
      table.items th{background:#fdecc8}
      .grand{background:#f6a417}
    `,
  },
  cloud: {
    tagline: "Business email and storage",
    css: `
      .page{color:#0f2540;--line:#c9dcf0}
      header{padding:40px 0 24px;border-bottom:4px solid #1a7bd0}
      .brand b{font:700 25px/1.15 "Libre Franklin";color:#1a7bd0;letter-spacing:-.5px}
      .page{font-family:"Libre Franklin","Noto Sans","Noto Sans Deva"}
      .title{color:#1a7bd0;text-align:left;font-size:24px;padding:0;margin-top:24px}
      .parties{border:0}.parties>div{padding:0}.parties>div+div{border-left:3px solid #1a7bd0;padding-left:18px}
      table.items{margin-top:30px}
      .items th,.items td,.tax th,.tax td{border-width:0 0 1px;padding:12px 9px}
      table.items th{background:#e8f3fd;color:#12589a;border:0}
      .grand{background:#1a7bd0;color:#fff;border-radius:6px}
      .words{border-width:1px 0;padding:12px 0}
    `,
  },
  fabrics: {
    tagline: "Curtains, upholstery and made-to-measure",
    css: `
      .page{color:#33141a;--line:#ddbfc4}
      .page::before{content:"";position:absolute;inset:16px;border:2px solid #7b1e32;outline:1px solid #7b1e32;outline-offset:-7px;pointer-events:none}
      header{padding:44px 0 20px;justify-content:center;text-align:center}
      .brand b{font:700 34px/1.1 "Lora";color:#7b1e32}
      header .id{display:none}header .own{display:block!important}
      .title{color:#7b1e32;border-top:1px solid #7b1e32;border-bottom:1px solid #7b1e32}
      .page{font-family:"Lora","Noto Sans","Noto Sans Deva";font-size:13.5px}
      table.items th{background:#7b1e32;color:#fff}
      .items td{border-width:0 1px;padding:13px 9px}.items{border-bottom:1px solid var(--line)}
      .below{flex-direction:column;gap:0}.tax{width:100%}.sum{width:100%;margin-top:14px}
      .words{text-align:center;border:0;margin-top:14px}
      .grand{background:#f7e4e7;color:#7b1e32}
    `,
  },
  transport: {
    tagline: "Tempo hire and local goods transport",
    css: `
      .page{--line:#222;font-family:"Courier Prime","Noto Sans","Noto Sans Deva";font-size:14px}
      .items th,.items td{padding:7px 9px}
      .items td{border-width:0 1px}.items tr:last-child td{padding-bottom:150px}.items{border-bottom:1px solid #222}
      header{padding:34px 0 16px}
      .brand b{font:700 38px/1 "Barlow Condensed";color:#0d6b3c}
      .title{border:1.5px solid #222;border-bottom:0}
      .parties{margin-top:0!important}
      .grand{background:#d9efe2}
    `,
  },
};

/** An Indian tax invoice: bilingual title, GSTINs, HSN/SAC codes, tax summary, amount in words. */
export const gstTaxInvoice: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { amount, money, qty } = helpers(sample);
  const theme = THEMES[sample.firm]!;
  return {
    paper: A4,
    css: `
      .page{font:400 13px/1.5 "Noto Sans","Noto Sans Deva";padding:0 44px;--line:#cbb98f}
      header{display:flex;justify-content:space-between;align-items:center}
      .brand small{display:block;margin-top:5px;font-size:12.5px}
      .own{display:none!important}
      .id{text-align:right;font-size:12.5px}
      .title{text-align:center;font-weight:700;font-size:15px;padding:7px;margin-top:14px}
      .parties{display:grid;grid-template-columns:1.25fr 1fr;border:1px solid var(--line);margin-top:14px}
      .parties>div{padding:12px 14px}.parties>div+div{border-left:1px solid var(--line)}
      .parties dl{display:grid;grid-template-columns:auto 1fr;gap:3px 14px}
      .parties dd{font-weight:600;text-align:right}
      i{font-style:normal;font-size:11.5px;opacity:.75}
      table.items{margin-top:16px}
      .items th,.items td,.tax th,.tax td{border:1px solid var(--line);padding:8px 9px;font-variant-numeric:tabular-nums}
      th{font-size:12px;font-weight:600}
      .below{display:flex;justify-content:space-between;gap:26px;margin-top:18px;align-items:flex-start}
      .tax{width:350px;font-size:12px}.tax th,.tax td{padding:6px 8px}
      .sum{width:290px}
      .sum div{display:flex;justify-content:space-between;padding:6px 12px}
      .grand{font-weight:700;font-size:18px;padding:10px 12px!important;margin-top:5px}
      .words{margin-top:22px;border:1px solid var(--line);padding:11px 14px;font-weight:600}
      .foot{position:absolute;left:44px;right:44px;bottom:48px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12.5px}
      .sign{text-align:center;width:270px;border-top:1px solid currentColor;padding-top:6px}
      ${theme.css}
    `,
    pages: [
      `<header>
        <div class="brand">${val("supplier.name", x.supplier.name!, "b")}<small>${esc(theme.tagline)} · ${esc(x.supplier.address!)}</small><small class="own">GSTIN ${esc(x.supplier.tax_id!)}</small></div>
        <div class="id"><i>GSTIN</i><br><b>${esc(x.supplier.tax_id!)}</b></div>
      </header>
      <div class="title">TAX INVOICE / कर बीजक</div>
      <section class="parties">
        <div><i>Buyer / खरीदार</i><br><b>${esc(x.buyer.name!)}</b><br>Pune, Maharashtra<br><i>GSTIN</i> ${esc(x.buyer.tax_id!)}</div>
        <div><dl>
          <dt>Invoice no.</dt><dd>${val("invoice_number", x.invoice_number!)}</dd>
          <dt>Date / दिनांक</dt><dd>${val("issue_date", x.date_as_printed!)}</dd>
          <dt>Due date</dt><dd>${val("due_date", render.due_as_printed!)}</dd>
          <dt>Place of supply</dt><dd>${esc(render.place!)}</dd>
          ${x.payment_terms ? `<dt>Terms</dt><dd>${esc(x.payment_terms)}</dd>` : ""}
        </dl></div>
      </section>
      <table class="items"><tr><th>No.</th><th>Description / विवरण</th><th>HSN/SAC</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">GST</th><th class="r">Amount (₹)</th></tr>
      ${x.line_items
        .map(
          (line, i) =>
            `<tr><td>${i + 1}</td><td>${esc(line.description)}</td><td>${esc(line.code!)}</td><td class="r">${qty(line.quantity)}</td><td class="r">${amount(line.unit_price)}</td><td class="r">${esc(line.tax_rate!)}%</td><td class="r">${val(`line_items.${i}.amount`, amount(line.amount))}</td></tr>`,
        )
        .join("")}</table>
      <div class="below">
        <table class="tax"><tr><th>Tax</th><th class="r">Taxable value</th><th class="r">Tax amount</th></tr>
        ${x.tax_lines.map((line) => `<tr><td>${esc(line.label)}</td><td class="r">${amount(line.taxable_amount)}</td><td class="r">${amount(line.amount)}</td></tr>`).join("")}</table>
        <div class="sum">
          <div><span>Taxable value</span>${val("subtotal", amount(x.subtotal))}</div>
          <div><span>Total tax</span>${val("tax_total", amount(x.tax_total))}</div>
          ${x.rounding_adjustment ? `<div><span>Round off</span>${val("rounding_adjustment", `+${amount(x.rounding_adjustment)}`)}</div>` : ""}
          <div class="grand"><span>Total / कुल</span>${val("total", money(x.total))}</div>
        </div>
      </div>
      <div class="words"><i>Amount in words</i><br>${esc(amountInWords(x.total!))}</div>
      <div class="foot">
        <div><i>Bank account</i> ${esc(render.bank!)}<br><i>Questions</i> ${esc(render.email!)}</div>
        <div class="sign">For ${esc(x.supplier.name!)}<br><i>Computer generated, no&nbsp;signature&nbsp;needed</i></div>
      </div>`,
    ],
  };
};
