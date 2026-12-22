import { db } from '@/data/db';
import type { LedgerEntry } from '@/domain/suppliers';
import { preview } from './preview';
import { deliveryReceipt, paymentReceipt, repairSticker, purchaseInvoice, supplierPaymentReceipt, saleInvoice, type PaymentReceipt } from './receipts';

export const previewSaleInvoice = (saleId: string) => preview(saleInvoice(db, saleId));
export const previewRepairSticker = (repairId: string) => preview(repairSticker(db, repairId));
export const previewDeliveryReceipt = (repairId: string) => preview(deliveryReceipt(db, repairId));
export const previewPaymentReceipt = (a: PaymentReceipt) => preview(paymentReceipt(a));
export const previewPurchaseInvoice = (purchaseId: string) => preview(purchaseInvoice(db, purchaseId));
export const previewSupplierPayment = (payment: LedgerEntry) => preview(supplierPaymentReceipt(payment));
