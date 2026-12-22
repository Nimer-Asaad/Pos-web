import { fmtFull } from '@/core/dates';
import type { Reader } from '@/data/store';
import { repairLines } from '@/domain/repairs';
import { saleLines } from '@/domain/sales';
import { purchaseDetails, type LedgerEntry } from '@/domain/suppliers';
import { sum } from '@/domain/util';

// The four papers of the original, as HTML, and two for suppliers.
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (cents: number) => `${cents < 0 ? '-' : ''}₪${Math.floor(Math.abs(cents) / 100)}.${(Math.abs(cents) % 100).toString().padStart(2, '0')}`;

const p = (text: string, style = '') => `<p dir="auto"${style && ` style="${style}"`}>${esc(text)}</p>`;
const bold = (text: string) => p(text, 'font-weight:700');
const row = (label: string, value: string, cls = '') => `<div class="row ${cls}"><span dir="auto">${esc(label)}</span><span dir="ltr">${esc(value)}</span></div>`;
const gap = (h: number) => `<div style="height:${h}pt"></div>`;
const table = (head: string[], rows: (string | number)[][]) =>
  `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td><bdi>${esc(c)}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table>`;
const title = (text: string) => `<h1>${esc(text)}</h1><hr>`;
const footer = (small?: string) => `<div class="end"><hr>${gap(8)}<div class="mid">Thank You - شكراً لك</div>${small ? `<div class="mid small">${esc(small)}</div>` : ''}</div>`;

export type Fonts = { regular: string; bold: string };

export function page(body: string, fonts?: Fonts): string {
  const faces = fonts ? `@font-face{font-family:Cairo;font-weight:400;src:url("${esc(fonts.regular)}")}@font-face{font-family:Cairo;font-weight:700;src:url("${esc(fonts.bold)}")}` : '';
  return `<!DOCTYPE html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>&nbsp;</title><style>${faces}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font:12pt/1.45 Cairo,Tahoma,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;min-height:296mm;padding:20mm;background:#fff;display:flex;flex-direction:column}
@media screen{body{background:#9e9e9e;padding:12px}.page{max-width:100%;margin:0 auto;box-shadow:0 2px 8px rgba(0,0,0,.4)}}
h1{font-size:20pt;text-align:center;margin-bottom:8pt}hr{border:0;border-top:1px solid #000;margin:4pt 0}
p{text-align:start}.page[dir=rtl] p{text-align:right}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #bdbdbd;padding:4pt;text-align:start}th{background:#e0e0e0}
.row{display:flex;justify-content:space-between;padding:2pt 0}.b{font-weight:700}.box{border:1px solid #000;border-radius:4pt;padding:8pt}
.end{margin-top:auto}.mid{text-align:center}.small{font-size:10pt;margin-top:4pt}
.sticker{width:7.2cm;height:5.1cm;padding:8pt;border:1px solid #000;border-radius:4pt;font-size:8pt;line-height:1.3;overflow:hidden}
.sticker p{text-align:left;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden}
</style></head><body>${body}</body></html>`;
}
const sheet = (body: string) => `<div class="page" dir="rtl">${body}</div>`;

export function saleInvoice(db: Reader, saleId: string): string {
  const sale = db.get('sales', saleId);
  if (!sale) throw new Error(`Sale not found: ${saleId}`);
  const items = saleLines(db, saleId);
  const services = db.where('serviceTransactions', 'saleId', saleId);
  const subtotal = sum(items, (l) => l.item.lineTotal) + sum(services, (s) => s.amountCents);
  // The sale's own total is without the services, which the customer paid together with it.
  const total = subtotal - sale.discount;
  const change = sale.paymentType === 'Cash' ? Math.max(0, sale.paid - total) : 0;
  return sheet([
    title('فاتورة بيع - Sale Invoice'), gap(4),
    p(`Date: ${fmtFull(new Date(sale.createdAt))}.000`), p(`Invoice ID: ${sale.id}`), gap(12),
    items.length ? table(['Name', 'Qty', 'Price', 'Total'], items.map((l) => [l.product.name, l.item.qty, money(l.item.unitPrice), money(l.item.lineTotal)])) : '',
    services.length ? gap(12) + bold('Services - الخدمات:') + gap(4) + table(['Service', 'Amount'], services.map((s) => [s.providerLabel ?? 'Service', money(s.amountCents)])) : '',
    gap(12), '<hr>', row('Subtotal:', money(subtotal)), row('Discount:', money(sale.discount)),
    '<hr>', row('Total:', money(total)), gap(8), row('Paid:', money(sale.paid)), row('Change:', money(change)), row('Payment type:', sale.paymentType),
    footer(),
  ].join(''));
}

/** The 7.2 x 5.1 cm sticker for the device, at the top left of the sheet. */
export function repairSticker(db: Reader, repairId: string): string {
  const r = db.get('repairs', repairId);
  if (!r) throw new Error(`Repair not found: ${repairId}`);
  return `<div class="page" dir="ltr"><div class="sticker">${[
    p('Repair Sticker', 'font-size:10pt;font-weight:700'), gap(3),
    p(`Date: ${fmtFull(new Date(r.createdAt))}`), p(`ID: ${r.id.slice(0, 12)}`), gap(3),
    p(`Customer: ${r.customerName}`), r.customerPhone?.trim() ? p(`Phone: ${r.customerPhone}`) : '', gap(2),
    p(`Device: ${r.device} ${r.model ?? ''}`), r.imei?.trim() ? p(`IMEI: ${r.imei}`) : '', gap(2),
    p(`Issue: ${r.issue}`, '-webkit-line-clamp:2'),
  ].join('')}</div></div>`;
}

export function deliveryReceipt(db: Reader, repairId: string): string {
  const r = db.get('repairs', repairId);
  if (!r) throw new Error(`Repair not found: ${repairId}`);
  const parts = repairLines(db, repairId);
  const partsTotal = sum(parts, (l) => l.part.unitPrice * l.part.qty);
  const paid = r.paidAtReceive + r.paidAtDelivery;
  const after = (r.finalCost > 0 ? r.finalCost : r.estimatedCost) - r.discount;
  const remaining = after - paid;
  return sheet([
    title('Delivery Receipt - وصل تسليم'), gap(12),
    p(`Date: ${fmtFull(new Date())}`), p(`Repair ID: ${r.id}`), gap(12),
    p(`Customer: ${r.customerName}`, 'font-size:14pt'), r.customerPhone != null ? p(`Phone: ${r.customerPhone}`) : '', gap(12),
    p(`Device: ${r.device}`), p(`Model: ${r.model ?? '-'}`), p(`IMEI: ${r.imei ?? '-'}`), gap(12), '<hr>', gap(8),
    parts.length ? bold('Parts Used:') + gap(4) + table(['Part', 'Qty', 'Price'], parts.map((l) => [l.product.name, l.part.qty, money(l.part.unitPrice)])) + gap(8) + row('Parts Total:', money(partsTotal)) + gap(4) : '',
    '<hr>', gap(8), bold('Payment Summary:'), gap(4),
    row('Labor/Service Cost:', money(r.estimatedCost)),
    parts.length ? row('Parts Cost:', money(partsTotal)) : '',
    r.finalCost > 0 ? row('Final Cost:', money(r.finalCost)) : '',
    r.discount > 0 ? row('Discount:', `-${money(r.discount)}`) + '<hr>' : '',
    row('Total After Discount:', money(after)), gap(8), '<hr>',
    row('Paid at Receive:', money(r.paidAtReceive)), row('Paid at Delivery:', money(r.paidAtDelivery)), '<hr>',
    `<div class="box">${row('Total Paid:', money(paid))}${remaining !== 0 ? gap(4) + row(remaining > 0 ? 'Remaining Balance:' : 'Overpaid:', money(Math.abs(remaining)), 'b') : ''}</div>`,
    footer(`Status: ${r.status}`),
  ].join(''));
}

export type PaymentReceipt = { customerName: string; customerPhone?: string | null; amount: number; remaining: number; note?: string | null };

export function paymentReceipt(a: PaymentReceipt): string {
  return sheet([
    title('Payment Receipt - وصل دفع'), gap(12),
    p(`Date: ${fmtFull(new Date())}`), gap(12),
    p(`Customer: ${a.customerName}`, 'font-size:14pt'), a.customerPhone ? p(`Phone: ${a.customerPhone}`) : '', gap(16), '<hr>', gap(8),
    `<div class="box" style="border-width:2px;padding:12pt;font-size:16pt">${row('Amount Paid:', money(a.amount), 'b')}</div>`, gap(12), '<hr>', gap(8),
    `<div class="box" style="border:0;background:#eee"><div class="row b"><span>Remaining Balance:</span><span dir="ltr" style="font-size:14pt;color:${a.remaining > 0 ? '#f44336' : '#4caf50'}">${esc(money(a.remaining))}</span></div></div>`,
    a.note ? gap(16) + bold('Note:') + gap(4) + p(a.note) : '',
    footer(a.remaining === 0 ? 'All debts cleared! - تم سداد جميع الديون!' : 'Partial payment received - تم استلام دفعة جزئية'),
  ].join(''));
}

export function purchaseInvoice(db: Reader, purchaseId: string): string {
  const d = purchaseDetails(db, purchaseId);
  if (!d) throw new Error(`Purchase not found: ${purchaseId}`);
  return sheet([
    title('فاتورة شراء - Purchase Invoice'), gap(4),
    p(`Date: ${fmtFull(new Date(d.purchase.createdAt))}`), p(`Invoice #: ${d.purchase.invoiceNumber ?? '-'}`), p(`Supplier: ${d.supplier?.name ?? '-'}`, 'font-size:14pt'), gap(12),
    table(['Name', 'Qty', 'Price', 'Total'], d.lines.map((l) => [l.product.name, l.item.qty, money(l.item.unitCost), money(l.item.lineTotal)])),
    gap(12), '<hr>', row('Total:', money(d.purchase.total)),
    d.returnedTotal > 0 ? row('Returned:', money(-d.returnedTotal)) : '', d.discount > 0 ? row('Discount:', money(-d.discount)) : '',
    row('Paid:', money(d.purchase.paid)), '<hr>', row('Remaining Balance:', money(d.balance), 'b'),
    footer(),
  ].join(''));
}

export function supplierPaymentReceipt(a: LedgerEntry): string {
  return sheet([
    title('Supplier Payment - وصل دفع لمورد'), gap(12),
    p(`Date: ${fmtFull(new Date(a.createdAt))}`), gap(12), p(`Supplier: ${a.supplierName ?? '-'}`, 'font-size:14pt'), gap(16), '<hr>', gap(8),
    `<div class="box" style="border-width:2px;padding:12pt;font-size:16pt">${row('Amount Paid:', money(a.total), 'b')}</div>`,
    a.description ? gap(16) + bold('Note:') + gap(4) + p(a.description) : '',
    footer(),
  ].join(''));
}
