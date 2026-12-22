import { db } from '@/data/db';
import { preview } from './preview';
import { deliveryReceipt, paymentReceipt, repairSticker, saleInvoice, type PaymentReceipt } from './receipts';

export const previewSaleInvoice = (saleId: string) => preview(saleInvoice(db, saleId));
export const previewRepairSticker = (repairId: string) => preview(repairSticker(db, repairId));
export const previewDeliveryReceipt = (repairId: string) => preview(deliveryReceipt(db, repairId));
export const previewPaymentReceipt = (a: PaymentReceipt) => preview(paymentReceipt(a));
