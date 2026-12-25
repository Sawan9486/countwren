import { FIRMS } from "../../../src/lib/samples/firms.ts";
import { esc, helpers, type Template } from "../html.ts";
import { handwriter } from "../handwriting.ts";

/** A printed bill pad filled in by hand, with one figure crossed out. */
export const handwrittenBill: Template = (sample) => {
  const { extraction: x, render } = sample;
  const { qty } = helpers(sample);
  const pen = handwriter(sample.id);
  // The hand leaves out ".00": 2,280 rather than 2,280.00.
  const whole = (value: string) => qty(value);
  const mark = (field: string, html: string) => `<span data-f="${field}">${html}</span>`;
  const blank = `<tr><td></td><td></td><td></td><td></td><td></td></tr>`;
  return {
    paper: { width: 560, height: 794 },
    css: `
      .page{font:500 13px/1.45 "Noto Sans";color:#1d5a3a;background:#fdf6dd;padding:26px 28px}
      .top{display:flex;justify-content:space-between;font-size:11.5px}
      .shop{text-align:center;font:700 34px/1.15 "Lora";margin-top:4px}
      .sub{text-align:center;margin-bottom:12px}
      .head{display:flex;justify-content:space-between;align-items:flex-end;border-top:2px solid #1d5a3a;padding-top:12px}
      .no{font-weight:700;color:#c02727;font-size:19px}
      .line{border-bottom:1px dotted #1d5a3a;flex:1;margin-left:8px;padding-left:8px}
      .to{display:flex;align-items:flex-end;margin:8px 0 14px}
      .ink{font:400 23px/1 "Kalam";color:#2b3f8c;opacity:.92;white-space:nowrap}
      th{border:1.5px solid #1d5a3a;padding:5px 7px;font-size:12px}
      td{border-left:1.5px solid #1d5a3a;border-right:1.5px solid #1d5a3a;border-bottom:1px solid #a9c8b2;height:41px;padding:4px 8px 0;vertical-align:bottom}
      tr:last-child td{border-bottom:1.5px solid #1d5a3a}
      .total{display:flex;justify-content:flex-end;align-items:center;gap:16px;margin-top:14px;font-weight:700;font-size:16px}
      .total .ink{font-size:29px;font-weight:700}
      .struck{position:relative;font-size:23px!important;font-weight:400!important}
      .struck svg{position:absolute;left:-5px;top:0;width:calc(100% + 10px);height:100%}
      .sign{position:absolute;right:28px;bottom:30px;text-align:center;font-size:11.5px}
      .sign .ink{display:block;font-size:30px;transform:rotate(-7deg);margin-bottom:4px}
      .terms{position:absolute;left:28px;bottom:30px;font-size:11px}
    `,
    pages: [
      `<div class="top"><span>Cash / Credit</span><span>Hardware, fittings, paints</span></div>
      <div class="shop">${mark("supplier.name", esc(x.supplier.name!))}</div>
      <div class="sub">${esc(x.supplier.address!)}</div>
      <div class="head"><span>Bill No. <span class="no">${mark("invoice_number", esc(x.invoice_number!))}</span></span>
        <span style="display:flex;width:190px;align-items:flex-end">Date <span class="line ink">${mark("issue_date", pen.write(x.date_as_printed!))}</span></span></div>
      <div class="to">M/s <span class="line ink">${pen.write(x.buyer.name!)}</span></div>
      <table><tr><th>No.</th><th>Particulars</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
      ${x.line_items
        .map(
          (line, i) => `<tr class="ink" style="position:relative;top:${pen.drift()}px">
          <td>${pen.write(String(i + 1))}</td><td>${pen.write(line.description)}</td>
          <td class="r">${i === 0 ? pen.openEight() : pen.write(whole(line.quantity!))}</td>
          <td class="r">${pen.write(whole(line.unit_price!))}</td>
          <td class="r">${mark(`line_items.${i}.amount`, pen.write(whole(line.amount!)))}</td></tr>`,
        )
        .join("")}${blank.repeat(3)}</table>
      <div class="total"><span class="ink struck">${pen.write(render.crossed_out!)}<svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M2 19C25 12 60 17 98 9M4 13C35 19 70 11 97 17" stroke="#2b3f8c" stroke-width="2.2" fill="none"/></svg></span>
        <span>Total</span><span class="ink">${mark("total", pen.write(`₹ ${whole(x.total!)}/-`))}</span></div>
      <div class="terms">Goods once sold will not be taken back.<br>Not registered under GST.</div>
      <div class="sign"><span class="ink">${pen.write(FIRMS.ironmonger.signature!)}</span>For ${esc(x.supplier.name!)}</div>`,
    ],
  };
};
