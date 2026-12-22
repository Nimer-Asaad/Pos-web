import { MemoryBackend } from '@/data/backends/memory';
import type { NewRow } from '@/data/schema';
import { seedDemo } from '@/data/seed';
import { Store, type Tx } from '@/data/store';
import { customerHistory, recordPayment, upsertCustomer } from './customers';
import { openDebtByCustomer, openDebtGroups, payDebts } from './debts';
import { addProductWithStock, adjustStock, createProductWithSupplier, deleteProduct, updateProduct } from './products';
import { addRepairPart, deleteRepair, deliverRepair, receiveRepair, removeRepairPart, repairLines } from './repairs';
import { allProfits, dashboard, inMaintenance, operationsOf, profitBreakdown, salesSummary, topParts, transactions, withdrawnCapital } from './reports';
import { reverse, undoReverse } from './reversal';
import { belowCost, changeDue, checkoutSale, discountProblem, invoiceNumbers, returnSale } from './sales';
import { addElectricity, addFarahnet, addService, addSideRevenue, addTelelink, dailyInventory, saveDailyInventory, serviceMargin, serviceTotals, serviceTypeOf, telelinkProfit, today } from './services';
import { cancelSupplierPayment, createPurchase, deleteSupplier, moveDiscountToPaid, paySupplier, purchasesList, returnPurchase, saveSupplier, supplierLedger, supplierSummary } from './suppliers';

let db: Store;
beforeEach(async () => {
  db = new Store(new MemoryBackend());
  await db.open();
});

const product = (p: Partial<NewRow<'products'>> & { id: string }) => ({ name: p.id, category: 'c', sellPrice: 10000, costPrice: 5000, qty: 10, trackImei: false, createdAt: Date.now(), ...p });
const addProduct = (p: Parameters<typeof product>[0]) => db.tx((tx) => addProductWithStock(tx, product(p)));
const qty = (id: string) => db.get('products', id)!.qty;
const balance = (id: string) => db.get('customers', id)!.balance;
const run = <A, R>(fn: (tx: Tx, a: A) => R, a: A) => db.tx((tx) => fn(tx, a));

// Carried over from test/pos_logic_test.dart
describe('paying', () => {
  test('change', () => {
    expect(changeDue('Cash', 10000, 5000)).toBe(0);
    expect(changeDue('Cash', 10000, 15000)).toBe(5000);
    expect(changeDue('Credit', 10000, 5000)).toBe(0);
  });

  const one = [{ name: 'Test Product', sellPrice: 10000, costPrice: 7000, qty: 1 }];

  test('a discount below cost is refused, naming the product and the amounts', () => {
    const text = discountProblem(one, 4000);
    for (const part of ['Discount rejected', 'Test Product', '₪70.00', '₪60.00', '₪10.00']) expect(text).toContain(part);
  });

  test('a discount down to the cost is fine', () => {
    expect(discountProblem(one, 2000)).toBeNull();
    expect(discountProblem(one, 3000)).toBeNull();
  });

  test('a discount above the subtotal is refused', () => expect(discountProblem(one, 10001)).toBe('Discount cannot exceed subtotal.'));

  test('the discount is shared out by value', () => {
    const lines = [{ name: 'Product A', sellPrice: 10000, costPrice: 8000, qty: 1 }, { name: 'Product B', sellPrice: 5000, costPrice: 3000, qty: 2 }];
    expect(belowCost(lines, 6000)).toEqual({ name: 'Product A', cost: 8000, net: 7000, gap: 1000 });
  });
});

// Carried over from test/repair_logic_test.dart
describe('repairs', () => {
  const receive = (a: Partial<Parameters<typeof receiveRepair>[1]> = {}) => run(receiveRepair, { customerName: 'Customer', device: 'Phone', issue: 'Fix', ...a });

  test('receiving stores the estimate', async () => {
    const id = await receive({ estimatedCost: 15000, paidAtReceive: 5000 });
    expect(db.get('repairs', id)).toMatchObject({ estimatedCost: 15000, paidAtReceive: 5000, status: 'Received' });
  });

  test('adding a part takes it from stock and removing it gives it back', async () => {
    await addProduct({ id: 'p' });
    const id = await receive();
    await run(addRepairPart, { repairId: id, productId: 'p', qty: 1, unitPrice: 10000 });
    expect(repairLines(db, id).map((l) => l.part.productId)).toEqual(['p']);
    expect(qty('p')).toBe(9);
    await run(removeRepairPart, repairLines(db, id)[0]!.part.id);
    expect(qty('p')).toBe(10);
  });

  test('a part from outside makes the supplier and the product', async () => {
    const id = await run(createProductWithSupplier, { name: 'External Part', sellPrice: 20000, costPrice: 15000, supplierName: 'New Supplier' });
    expect(db.get('suppliers', db.get('products', id)!.supplierId)!.name).toBe('New Supplier');
    await run(createProductWithSupplier, { name: 'Another', sellPrice: 1, costPrice: 1, supplierName: 'New Supplier' });
    expect(db.all('suppliers')).toHaveLength(1);
  });

  test('profit is the price after discount minus the parts', async () => {
    await addProduct({ id: 'p', sellPrice: 12000 });
    const id = await receive({ estimatedCost: 12000 });
    await run(addRepairPart, { repairId: id, productId: 'p', qty: 1, unitPrice: 12000 });
    await run(deliverRepair, { repairId: id, finalCost: 12000, discount: 2000, paidAtDelivery: 10000 });
    expect(dashboard(db, today())).toMatchObject({ repairs: 1, repairsProfit: 5000, totalProfit: 5000 });
    expect(topParts(db, today())).toEqual([{ productId: 'p', name: 'p', qty: 1 }]);
  });

  test('devices in maintenance are the ones not delivered', async () => {
    await receive();
    const id = await receive({ paidAtReceive: 5000 });
    expect(inMaintenance(db)).toBe(2);
    await run(deliverRepair, { repairId: id, finalCost: 15000, discount: 0, paidAtDelivery: 10000 });
    expect(inMaintenance(db)).toBe(1);
  });

  test('what is unpaid becomes one debt, updated and then settled', async () => {
    const id = await receive({ paidAtReceive: 1000, model: 'X' });
    const deliver = (paidAtDelivery: number) => run(deliverRepair, { repairId: id, finalCost: 10000, discount: 0, paidAtDelivery });
    expect(await deliver(2000)).toBe(7000);
    expect(await deliver(5000)).toBe(4000);
    expect(db.all('debts')).toMatchObject([{ amount: 4000, note: 'Phone (X)', isSettled: false }]);
    expect(await deliver(9500)).toBe(0);
    expect(db.all('debts')).toMatchObject([{ amount: 0, isSettled: true }]);
  });

  test('deleting gives the parts back and drops the debt', async () => {
    await addProduct({ id: 'p' });
    const id = await receive();
    await run(addRepairPart, { repairId: id, productId: 'p', qty: 3, unitPrice: 1 });
    await run(deliverRepair, { repairId: id, finalCost: 100, discount: 0, paidAtDelivery: 0 });
    await run(deleteRepair, id);
    expect([qty('p'), db.all('repairs').length, db.all('repairParts').length, db.all('debts').length]).toEqual([10, 0, 0, 0]);
  });
});

describe('sales', () => {
  let c: string;
  beforeEach(async () => {
    await addProduct({ id: 'p' });
    c = await run(upsertCustomer, { name: 'Ali', phone: '1' });
  });
  const sell = (a: Partial<Parameters<typeof checkoutSale>[1]> = {}) => run(checkoutSale, { items: [{ productId: 'p', qty: 2, unitPrice: 10000 }], customerId: c, discount: 1000, paid: 5000, paymentType: 'Credit', ...a });

  test('a credit sale moves stock, balance and debt together', async () => {
    const id = await sell();
    expect(db.get('sales', id)).toMatchObject({ total: 19000, paid: 5000, status: 'normal' });
    expect([qty('p'), balance(c)]).toEqual([8, 14000]);
    expect(db.all('debts')).toMatchObject([{ sourceType: 'sale', sourceId: id, amount: 14000, note: 'p x2', customerPhone: '1' }]);
    expect(db.all('stockMovements').at(-1)).toMatchObject({ type: 'out', qtyDelta: -2, reason: 'sale', refId: id });
  });

  test('a missing product stops the whole sale', async () => {
    await expect(sell({ items: [{ productId: 'p', qty: 1, unitPrice: 1 }, { productId: 'gone', qty: 1, unitPrice: 1 }] })).rejects.toThrow('Product not found');
    expect([qty('p'), db.all('sales').length]).toEqual([10, 0]);
    await expect(sell({ items: [] })).rejects.toThrow('Cart is empty');
  });

  test('returned pieces come off the invoice and its debt, and an empty invoice goes', async () => {
    const id = await sell();
    const line = db.where('saleItems', 'saleId', id)[0]!.id;
    const back = (n: number) => db.tx((tx) => returnSale(tx, id, [{ saleItemId: line, qty: n }]));
    await expect(back(3)).rejects.toThrow('exceeds');
    // Two at 100.00 with 10.00 off and 50.00 paid: one is worth 95.00, all of it off the debt of 140.00.
    expect(await back(1)).toEqual({ discount: 500, refund: 9500, offDebt: 9500, cash: 0 });
    expect([qty('p'), openDebtByCustomer(db).get(c)]).toEqual([9, 4500]);
    expect(db.get('sales', id)).toMatchObject({ total: 9500, discount: 500, paid: 5000 });
    expect(db.get('saleItems', line)).toMatchObject({ qty: 1, lineTotal: 10000 });
    expect(customerHistory(db, c).map((h) => h.type).sort()).toEqual(['return', 'sale']);
    await expect(back(2)).rejects.toThrow('exceeds');
    // The other: 45.00 off what is left of the debt and the 50.00 paid goes back.
    expect(await back(1)).toEqual({ discount: 500, refund: 9500, offDebt: 4500, cash: 5000 });
    expect([db.all('sales').length, db.all('saleItems').length, db.all('debts').length]).toEqual([0, 0, 0]);
  });

  test('cancelling and bringing back returns to the same state', async () => {
    const id = await sell();
    expect(await db.tx((tx) => reverse(tx, id, 'sale'))).toBe(true);
    expect([qty('p'), balance(c), openDebtGroups(db).length, salesSummary(db, today()).count]).toEqual([10, 0, 0, 0]);
    await expect(db.tx((tx) => returnSale(tx, id, [{ saleItemId: db.where('saleItems', 'saleId', id)[0]!.id, qty: 1 }]))).rejects.toThrow('cancelled');
    expect(await db.tx((tx) => reverse(tx, id, 'sale'))).toBe(false);
    expect(await db.tx((tx) => undoReverse(tx, id, 'sale'))).toBe(true);
    expect([qty('p'), balance(c), db.all('debts')[0]!.amount]).toEqual([8, 14000, 14000]);
    expect(await db.tx((tx) => undoReverse(tx, id, 'sale'))).toBe(false);
  });

  test('what was paid on a debt stays paid when a cancelled operation comes back', async () => {
    const id = await sell();
    const cycle = async (row: string, type: 'sale' | 'service') => {
      await db.tx((tx) => reverse(tx, row, type));
      const during = openDebtByCustomer(db).get(c);
      await db.tx((tx) => undoReverse(tx, row, type));
      return [during, openDebtByCustomer(db).get(c)];
    };
    await run(payDebts, { customerId: c, amount: 4000 });
    expect(await cycle(id, 'sale')).toEqual([undefined, 10000]);
    await run(payDebts, { customerId: c, amount: 10000 });
    expect(await cycle(id, 'sale')).toEqual([undefined, undefined]);

    const service = await run(addService, { category: 'x', provider: 'fawry', customerName: db.get('customers', c)!.name, amount: 700 });
    expect(await cycle(service, 'service')).toEqual([undefined, 700]);

    // Cancelled in the old program, which deleted the debt.
    const old = await sell();
    await db.tx((tx) => { reverse(tx, old, 'sale'); for (const d of tx.where('debts', 'sourceId', old)) tx.remove('debts', d.id); });
    await db.tx((tx) => undoReverse(tx, old, 'sale'));
    expect(openDebtByCustomer(db).get(c)).toBe(14700);
  });

  test('deleting a product drops its lines', async () => {
    const id = await sell();
    await run(deleteProduct, 'p');
    expect(db.where('saleItems', 'saleId', id)).toEqual([]);
  });

  test('typing a new quantity is recorded, and is not a withdrawal', async () => {
    const before = withdrawnCapital(db, today());
    await db.tx((tx) => updateProduct(tx, 'p', { name: 'new', qty: 7 }));
    expect(db.get('products', 'p')).toMatchObject({ name: 'new', qty: 7 });
    expect(db.all('stockMovements').at(-1)).toMatchObject({ type: 'out', qtyDelta: -3, reason: 'manual_count' });
    const count = db.all('stockMovements').length;
    await db.tx((tx) => updateProduct(tx, 'p', { qty: 7 }));
    expect([db.all('stockMovements').length, withdrawnCapital(db, today())]).toEqual([count, before]);
  });

  test('a cancelled repair comes back with its debt, also without a registered customer, and side revenue can be cancelled', async () => {
    const id = await run(receiveRepair, { customerName: 'Omar', device: 'd', issue: 'i' });
    await run(deliverRepair, { repairId: id, finalCost: 5000, discount: 0, paidAtDelivery: 1000 });
    await db.tx((tx) => reverse(tx, id, 'repair'));
    expect([openDebtGroups(db).length, dashboard(db, today()).totalProfit]).toEqual([0, 0]);
    await db.tx((tx) => undoReverse(tx, id, 'repair'));
    expect(db.all('debts')).toMatchObject([{ customerName: 'Omar', amount: 4000 }]);

    await db.tx((tx) => void addSideRevenue(tx, { category: 'x', description: 'y', amount: 1500 }));
    const side = db.all('sideRevenue')[0]!.id;
    expect(dashboard(db, today()).totalProfit).toBe(6500);
    await db.tx((tx) => reverse(tx, side, 'siderevenue'));
    expect(dashboard(db, today()).totalProfit).toBe(5000);
    await db.tx((tx) => undoReverse(tx, side, 'siderevenue'));
    expect(dashboard(db, today()).totalProfit).toBe(6500);
  });

  test('stock cannot be adjusted below zero', async () => {
    await expect(run(adjustStock, { productId: 'p', delta: -11, reason: 'x' })).rejects.toThrow('negative');
    await run(adjustStock, { productId: 'p', delta: -4, reason: 'x' });
    expect(qty('p')).toBe(6);
  });
});

describe('customers and debts', () => {
  test('a payment pays the oldest debts first', async () => {
    const c = await run(upsertCustomer, { name: 'Ali' });
    const debt = (id: string, amount: number, createdAt: number) => ({ id, customerId: c, customerName: 'Ali', sourceType: 'sale', sourceId: id, amount, createdAt });
    await db.tx((tx) => { tx.insert('debts', debt('new', 500, 2)); tx.insert('debts', debt('old', 300, 1)); });
    expect(await run(payDebts, { customerId: c, amount: 400 })).toBe(0);
    expect([db.get('debts', 'old')!.isSettled, db.get('debts', 'new')!.amount]).toEqual([true, 400]);
    expect(await run(payDebts, { customerId: c, amount: 1000 })).toBe(600);
    expect(db.all('payments')).toMatchObject([{ amount: 400, direction: 'in' }, { amount: 1000 }]);
  });

  test('unregistered customers are grouped and paid by name', async () => {
    const debt = (id: string, customerName: string, customerId: string | null) => ({ id, customerId, customerName, sourceType: 'repair', sourceId: id, amount: 100, createdAt: 1 });
    await db.tx((tx) => { tx.insert('debts', debt('1', 'Sami', null)); tx.insert('debts', debt('2', ' sami ', '')); tx.insert('debts', debt('3', 'Omar', null)); });
    expect(openDebtGroups(db).map((g) => [g.key, g.total]).sort()).toEqual([['name:omar', 100], ['name:sami', 200]]);
    await run(payDebts, { customerName: 'Sami', amount: 500 });
    expect(openDebtGroups(db).map((g) => g.total)).toEqual([100, 100]);
  });

  test('receiving lowers the balance and paying raises it', async () => {
    const c = await run(upsertCustomer, { name: 'Ali' });
    await run(recordPayment, { customerId: c, amount: 300, direction: 'receive' });
    await run(recordPayment, { customerId: c, amount: 100, direction: 'pay' });
    expect(balance(c)).toBe(-200);
    await expect(run(recordPayment, { customerId: c, amount: 0, direction: 'pay' })).rejects.toThrow('positive');
  });
});

describe('suppliers', () => {
  let s: string;
  beforeEach(async () => {
    await addProduct({ id: 'p' });
    await run(saveSupplier, { name: 'Sup', phone: null, address: null });
    s = db.all('suppliers')[0]!.id;
  });
  const buy = (a: Partial<Parameters<typeof createPurchase>[1]> = {}) =>
    run(createPurchase, { supplierId: s, invoiceNumber: null, items: [{ productId: 'p', qty: 5, unitCost: 6000, lineTotal: 30000 }], paid: 10000, discount: 1000, ...a });

  test('buying adds stock and sets the new cost', async () => {
    await buy();
    expect(db.get('products', 'p')).toMatchObject({ qty: 15, costPrice: 6000 });
    expect(supplierSummary(db, s)).toMatchObject({ totalPurchased: 30000, totalPaid: 11000, balance: 19000, totalItems: 1, totalInvoices: 1 });
  });

  test('payments and their discounts lower what is owed, and cancelling undoes it', async () => {
    const id = await buy();
    const pay = await run(paySupplier, { purchaseId: id, supplierId: s, amount: 5000, discount: 500 });
    await run(paySupplier, { purchaseId: null, supplierId: s, amount: 2000, discount: 100 });
    expect(supplierSummary(db, s)!.balance).toBe(19000 - 5500 - 2100);
    expect(supplierLedger(db, s).map((e) => [e.type, e.total, e.paid]).sort()).toEqual([['payment', 2100, 2100], ['purchase', 30000, 16500]]);
    expect(await run(cancelSupplierPayment, pay)).toBe(true);
    expect(db.get('purchases', id)!.paid).toBe(10000);
    expect(profitBreakdown(db, today())).toMatchObject({ purchaseDiscounts: 1000, paymentDiscounts: 100, totalProfit: 1100 });
  });

  test('a return is limited to what is left of the line and in stock', async () => {
    const id = await buy();
    const line = db.where('purchaseItems', 'purchaseId', id)[0]!.id;
    const back = (n: number) => run(returnPurchase, { purchaseId: id, supplierId: s, items: [{ purchaseItemId: line, qty: n }] });
    await back(2);
    await expect(back(4)).rejects.toThrow('exceeds');
    expect([qty('p'), supplierSummary(db, s)!.totalPurchased]).toEqual([13, 18000]);
    await expect(run(returnPurchase, { purchaseId: id, supplierId: 'x', items: [{ purchaseItemId: line, qty: 1 }] })).rejects.toThrow('mismatch');
  });

  test('a discount typed by mistake moves to paid', async () => {
    const id = await buy();
    await run(moveDiscountToPaid, id);
    expect(db.get('purchases', id)).toMatchObject({ paid: 11000, discount: 0 });
  });

  test('invoices are numbered per day in the order they were made', async () => {
    const at = (h: number) => new Date(2026, 0, 5, h).getTime();
    await buy({ createdAt: at(12) });
    await buy({ createdAt: at(9) });
    expect(purchasesList(db, { supplier: 'su', range: null }).map((e) => e.invoiceNumber)).toEqual(['2026-01-05-002', '2026-01-05-001']);
    expect(purchasesList(db, { supplier: 'zz', range: null })).toEqual([]);
  });

  test('deleting a supplier takes its purchases', async () => {
    await buy();
    await run(deleteSupplier, s);
    expect([db.all('purchases').length, db.all('purchaseItems').length, db.all('suppliers').length]).toEqual([0, 0, 0]);
  });
});

describe('services', () => {
  it('groups the day by balance, with everything PalPay under one', async () => {
    await run(addService, { category: 'telelink', provider: 'telelink', amount: 5000, profit: 150 });
    await run(addService, { category: 'telelink', provider: 'telelink', amount: 1000, profit: 30 });
    await run(addService, { category: 'palpay', provider: 'electricity', amount: 10000 });
    const totals = serviceTotals(db, new Date());
    expect(totals.get('telelink')).toEqual({ sales: 6000, profit: 180 });
    expect(totals.get('palpay')).toEqual({ sales: 10000, profit: 50 });
    expect(totals.has('electricity')).toBe(false);
  });

  test('electricity and mada always earn half a percent', async () => {
    await run(addService, { category: 'websites', provider: 'electricity', amount: 10000, profit: 900 });
    await run(addService, { category: 'websites', provider: 'fawry', amount: 10000, profit: 900 });
    expect(db.all('serviceTransactions').map((t) => t.profitCents)).toEqual([50, 900]);
  });

  test('a service with a name goes on that customer', async () => {
    await run(addService, { category: 'palpay', provider: 'fawry', customerName: ' Ali ', amount: 700 });
    await run(addService, { category: 'palpay', provider: 'fawry', customerName: 'Ali', amount: 300 });
    expect(db.all('customers')).toMatchObject([{ name: 'Ali', balance: 0 }]);
    expect(openDebtGroups(db)[0]!.total).toBe(1000);
  });

  test('telelink profit by category', () => {
    expect(telelinkProfit(10000, 'bills')).toMatchObject({ base: 150, bonus: 0, final: 150, cost: 9850, low: false });
    expect(telelinkProfit(10000, 'games')).toMatchObject({ base: 606, bonus: 100, final: 706 });
    expect(telelinkProfit(1000, 'balance')).toMatchObject({ final: 30, low: true });
    expect(telelinkProfit(0, 'games').final).toBe(0);
  });

  test('what the other providers earn', () => {
    const margin = (category: string, provider: string, platform: 'balance' | 'bundle' | 'roaming' = 'balance') => serviceMargin(10000, serviceTypeOf(category, provider, platform))!.profit;
    expect([margin('websites', 'platform'), margin('websites', 'platform', 'bundle'), margin('websites', 'platform', 'roaming')]).toEqual([300, 326, 439]);
    expect([margin('websites', 'fawry'), margin('websites', 'farahnet'), margin('palpay', 'electricity'), margin('palpay', 'mada'), margin('palpay', 'other')]).toEqual([150, 200, 50, 50, 300]);
    expect(serviceMargin(1000, 'bills')).toMatchObject({ profit: 15, low: true, loss: false });
    expect(serviceMargin(0, 'bills')).toBeNull();
  });

  test('the period totals', async () => {
    const op = { customerName: 'x', operatedAt: Date.now() };
    await run(addTelelink, { ...op, amount: 1000, operationType: 'Balance', notes: 'n' });
    await run(addElectricity, { ...op, amount: 1000, subscriptionNumber: null, operationType: 'Electricity' });
    await run(addFarahnet, { ...op, amount: 1099 });
    await run(addSideRevenue, { category: 'icloud', description: 'd', amount: 500 });
    expect(profitBreakdown(db, today())).toMatchObject({ telelinkProfit: 20, electricityProfit: 5, sideRevenue: 500, totalProfit: 25, totalRevenue: 2500 });
    expect(transactions(db, today()).map((t) => [t.type, t.profit, t.description]).sort()).toEqual([
      ['electricity', 5, 'Electricity - '], ['farahnet', 21, null], ['siderevenue', 500, 'icloud - d'], ['telelink', 20, 'Balance|n'],
    ]);
    const { id } = db.all('telelinkOperations')[0]!;
    await db.tx((tx) => reverse(tx, id, 'telelink'));
    expect(profitBreakdown(db, today()).telelinkProfit).toBe(0);
  });

  test('operations of one provider, found by name in the description', async () => {
    const op = { customerName: 'x', operatedAt: Date.now() };
    await run(addTelelink, { ...op, amount: 1000, operationType: 'Balance' });
    await run(addService, { category: 'websites', provider: 'platform', amount: 200 });
    await run(addService, { category: 'websites', provider: 'other', providerLabel: 'تيلي لينك', amount: 300 });
    await run(addSideRevenue, { category: 'other', description: 'fawry', amount: 500 });
    const amounts = (g: Parameters<typeof operationsOf>[2]) => operationsOf(db, today(), g).map((t) => t.amount).sort();
    expect([amounts('telelink'), amounts('platform'), amounts('fawry'), amounts('farahnet'), amounts('sales')]).toEqual([[1000, 300], [200], [500], [], []]);
    expect(allProfits(db, today())).toBe(520);
  });

  test('the daily count keeps what was not typed again', async () => {
    const day = new Date();
    await run(saveDailyInventory, { day, provider: 'telelink', opening: 500, notes: 'a' });
    await run(saveDailyInventory, { day, provider: 'telelink', closing: 300 });
    expect(dailyInventory(db, day)).toMatchObject([{ openingBalanceCents: 500, closingBalanceCents: 300, notes: 'a' }]);
  });
});

test('an empty database gets the demo products once', async () => {
  await db.tx(seedDemo);
  await db.tx(seedDemo);
  expect([db.all('products').length, db.all('customers').length]).toEqual([5, 1]);
});

test('invoice numbers start again every day', () => {
  const at = (id: string, day: number, hour: number) => ({ id, createdAt: new Date(2026, 0, day, hour).getTime() }) as Parameters<typeof invoiceNumbers>[0][number];
  expect(Object.fromEntries(invoiceNumbers([at('c', 6, 9), at('b', 5, 12), at('a', 5, 8)]))).toEqual({ a: '20260105-001', b: '20260105-002', c: '20260106-001' });
});
