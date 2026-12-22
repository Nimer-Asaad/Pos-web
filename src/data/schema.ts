/**
 * The 30 tables of the original program, column for column.
 * Money is whole agorot. Times are epoch milliseconds in the app and timestamptz in the database.
 * `?` means the column may be null, `=x` is its default.
 */
export const schema = {
  products: { id: 'text', name: 'text', barcode: 'text?', category: 'text', supplierId: 'text?', sellPrice: 'int', costPrice: 'int', qty: 'int', trackImei: 'bool', imagePath: 'text?', createdAt: 'time' },
  customers: { id: 'text', name: 'text', phone: 'text?', balance: 'int=0', createdAt: 'time' },
  payments: { id: 'text', customerId: 'text', amount: 'int', direction: 'text', note: 'text?', createdAt: 'time' },
  sales: { id: 'text', customerId: 'text?', total: 'int', discount: 'int', paid: 'int', paymentType: 'text', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  saleItems: { id: 'text', saleId: 'text', productId: 'text', qty: 'int', unitPrice: 'int', lineTotal: 'int' },
  purchaseInvoices: { id: 'text', invoiceNumber: 'text', supplier: 'text', total: 'int', createdAt: 'time' },
  purchaseInvoiceItems: { id: 'text', purchaseInvoiceId: 'text', productId: 'text', qty: 'int', purchasePrice: 'int', salePrice: 'int', lineTotal: 'int' },
  suppliers: { id: 'text', name: 'text', phone: 'text?', address: 'text?', createdAt: 'time' },
  purchases: { id: 'text', supplierId: 'text?', invoiceNumber: 'text?', total: 'int', paid: 'int', discount: 'int=0', createdAt: 'time' },
  purchaseItems: { id: 'text', purchaseId: 'text', productId: 'text', qty: 'int', unitCost: 'int', lineTotal: 'int' },
  purchasePayments: { id: 'text', purchaseId: 'text?', supplierId: 'text', amount: 'int', discount: 'int=0', description: 'text?', paymentDate: 'time', createdAt: 'time' },
  repairs: {
    id: 'text', customerId: 'text?', customerName: 'text', customerPhone: 'text?', device: 'text', model: 'text?', imei: 'text?', issue: 'text', status: 'text',
    estimatedCost: 'int=0', finalCost: 'int=0', discount: 'int=0', paidAtReceive: 'int=0', paidAtDelivery: 'int=0', totalPaid: 'int=0',
    createdAt: 'time', updatedAt: 'time', transactionStatus: 'text=normal', reversedAt: 'time?',
  },
  repairParts: { id: 'text', repairId: 'text', productId: 'text', qty: 'int', unitPrice: 'int', lineTotal: 'int' },
  stockMovements: { id: 'text', productId: 'text', type: 'text', qtyDelta: 'int', reason: 'text', refId: 'text?', createdAt: 'time' },
  debts: {
    id: 'text', customerId: 'text?', customerName: 'text', customerPhone: 'text?', sourceType: 'text', sourceId: 'text', amount: 'int',
    dueDate: 'time?', note: 'text?', createdAt: 'time', isSettled: 'bool=false', settledAt: 'time?',
  },
  electricityRecharges: { id: 'text', customerName: 'text', subscriptionNumber: 'text?', amount: 'int', operatedAt: 'time', operationType: 'text=Electricity', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  walletOperations: { id: 'text', customerName: 'text', amount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  telelinkOperations: { id: 'text', customerName: 'text', amount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  farahnetPayments: { id: 'text', customerName: 'text', amountPaid: 'int', profitAmount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  programTopups: { id: 'text', programType: 'text', amount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  settlements: { id: 'text', programType: 'text', amount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time' },
  repairPartOrders: { id: 'text', repairId: 'text', partId: 'text', supplierId: 'text?', operatedAt: 'time', status: 'text=Pending', quantity: 'int', notes: 'text?', createdAt: 'time' },
  serviceTransactions: {
    id: 'text', category: 'text', provider: 'text', providerLabel: 'text?', serviceType: 'text=bills', customerName: 'text?', amountCents: 'int', providerCostCents: 'int=0',
    createdAt: 'time', notes: 'text?', saleId: 'text?', profitBaseCents: 'int=0', bonusProfitCents: 'int=0', profitCents: 'int?', finalProfitCents: 'int=0', profitPercent: 'real=0',
    status: 'text=normal', reversedAt: 'time?',
  },
  cashDrawerEvents: { id: 'text', eventType: 'text', createdAt: 'time', notes: 'text?' },
  serviceDailyInventory: { id: 'text', date: 'time', provider: 'text', openingBalanceCents: 'int=0', closingBalanceCents: 'int=0', notes: 'text?', createdAt: 'time' },
  sideRevenue: { id: 'text', category: 'text', description: 'text', customerName: 'text?', amount: 'int', operatedAt: 'time', notes: 'text?', createdAt: 'time', status: 'text=normal', reversedAt: 'time?' },
  supplierRequestedProducts: { id: 'text', supplierId: 'text', productName: 'text', requestedQty: 'int=1', customerNote: 'text?', status: 'text=pending', createdAt: 'time', updatedAt: 'time' },
  missingProductsNotes: { id: 'text', itemName: 'text', requestedQty: 'int=1', customerNote: 'text?', status: 'text=open', createdAt: 'time', updatedAt: 'time' },
  purchaseReturns: { id: 'text', purchaseId: 'text', supplierId: 'text', total: 'int', note: 'text?', createdAt: 'time' },
  purchaseReturnItems: { id: 'text', purchaseReturnId: 'text', purchaseId: 'text', purchaseItemId: 'text', productId: 'text', qty: 'int', unitCost: 'int', lineTotal: 'int', createdAt: 'time' },
} as const;

export type Schema = typeof schema;
export type TableName = keyof Schema;
export const tableNames = Object.keys(schema) as TableName[];

type Base = { text: string; int: number; real: number; bool: boolean; time: number };
type Value<C> = C extends `${infer B extends keyof Base}=${string}` ? Base[B] : C extends `${infer B extends keyof Base}?` ? Base[B] | null : C extends keyof Base ? Base[C] : never;
type Optional<T extends TableName> = { [K in keyof Schema[T]]: Schema[T][K] extends `${string}=${string}` | `${string}?` ? K : never }[keyof Schema[T]];

export type Row<T extends TableName> = { -readonly [K in keyof Schema[T]]: Value<Schema[T][K]> };
export type NewRow<T extends TableName> = Omit<Row<T>, Optional<T>> & Partial<Pick<Row<T>, Optional<T> & keyof Row<T>>>;
export type AnyRow = { id: string } & Record<string, unknown>;

export type Product = Row<'products'>;
export type Customer = Row<'customers'>;
export type Payment = Row<'payments'>;
export type Sale = Row<'sales'>;
export type SaleItem = Row<'saleItems'>;
export type Supplier = Row<'suppliers'>;
export type Purchase = Row<'purchases'>;
export type PurchaseItem = Row<'purchaseItems'>;
export type PurchasePayment = Row<'purchasePayments'>;
export type Repair = Row<'repairs'>;
export type RepairPart = Row<'repairParts'>;
export type RepairPartOrder = Row<'repairPartOrders'>;
export type Debt = Row<'debts'>;
export type ServiceTransaction = Row<'serviceTransactions'>;
export type SideRevenue = Row<'sideRevenue'>;
export type SupplierRequest = Row<'supplierRequestedProducts'>;
export type MissingNote = Row<'missingProductsNotes'>;

export type ColumnInfo = { name: string; type: keyof Base; nullable: boolean; def?: string | number | boolean };

export function columns(table: TableName): ColumnInfo[] {
  return Object.entries(schema[table] as Record<string, string>).map(([name, spec]) => {
    const [head = '', raw] = spec.split('=');
    const type = head.replace('?', '') as keyof Base;
    const def = raw === undefined ? undefined : type === 'text' ? raw : type === 'bool' ? raw === 'true' : Number(raw);
    return { name, type, nullable: head.endsWith('?'), def };
  });
}

/** A complete row: missing columns get their default, or null. */
export function fillRow<T extends TableName>(table: T, row: NewRow<T>): Row<T> {
  const out: Record<string, unknown> = {};
  for (const c of columns(table)) {
    const v = (row as Record<string, unknown>)[c.name];
    if (v !== undefined) out[c.name] = v;
    else if (c.def !== undefined) out[c.name] = c.def;
    else if (c.nullable) out[c.name] = null;
    else throw new Error(`${table}.${c.name} is required`);
  }
  return out as Row<T>;
}

/** camelCase -> snake_case, for the database side. */
export const snake = (s: string) => s.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
