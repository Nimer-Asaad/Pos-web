import { MemoryBackend } from '@/data/backends/memory';
import { Store } from '@/data/store';
import { openDebtGroups, payDebts } from './debts';
import { addProductWithStock } from './products';
import { addRepairPart, deliverRepair, receiveRepair } from './repairs';
import { allProfits, dashboard, profitBreakdown, salesSummary, withdrawnCapital } from './reports';
import { reverse } from './reversal';
import { checkoutSale, returnSale } from './sales';
import { addService, addSideRevenue, saveDailyInventory, serviceTotals, today } from './services';
import { createPurchase, paySupplier, purchaseDetails, returnPurchase, saveSupplier } from './suppliers';

// One day in the shop from opening to closing. Every expected figure was worked out by hand.
test('a whole day adds up', async () => {
  const db = new Store(new MemoryBackend());
  await db.open();
  const now = Date.now();
  await db.tx((tx) => {
    addProductWithStock(tx, { id: 'screen', name: 'screen', category: 'c', sellPrice: 25000, costPrice: 15000, qty: 5, trackImei: false, createdAt: now });
    addProductWithStock(tx, { id: 'cable', name: 'cable', category: 'c', sellPrice: 3000, costPrice: 1000, qty: 20, trackImei: false, createdAt: now });
    tx.insert('customers', { id: 'ali', name: 'Ali', createdAt: now });
    saveSupplier(tx, { name: 'Supplier', phone: null, address: null });
  });
  const supplierId = db.all('suppliers')[0]!.id;
  const stock = () => [db.get('products', 'screen')!.qty, db.get('products', 'cable')!.qty];

  // Buying: 10 cables at 12.00, 5.00 off, 50.00 paid now and 60.00 later. Two go back.
  const purchaseId = await db.tx((tx) => createPurchase(tx, { supplierId, invoiceNumber: '1', items: [{ productId: 'cable', qty: 10, unitCost: 1200, lineTotal: 12000 }], paid: 5000, discount: 500 }));
  await db.tx((tx) => paySupplier(tx, { purchaseId, supplierId, amount: 6000, discount: 0 }));
  await db.tx((tx) => returnPurchase(tx, { purchaseId, supplierId, items: [{ purchaseItemId: db.all('purchaseItems')[0]!.id, qty: 2 }] }));
  // 120.00 less 24.00 returned, 5.00 off and 110.00 paid.
  expect(purchaseDetails(db, purchaseId)).toMatchObject({ returnedTotal: 2400, discount: 500, balance: -1900 });
  expect(stock()).toEqual([5, 28]);
  expect(db.get('purchases', purchaseId)!.paid).toBe(11000);

  // Cash: a screen and two cables. 310.00 less 174.00 cost.
  await db.tx((tx) => checkoutSale(tx, { items: [{ productId: 'screen', qty: 1, unitPrice: 25000 }, { productId: 'cable', qty: 2, unitPrice: 3000 }], discount: 0, paid: 31000, paymentType: 'Cash' }));
  // On credit: a screen for Ali, 100.00 of 240.00 paid.
  await db.tx((tx) => checkoutSale(tx, { items: [{ productId: 'screen', qty: 1, unitPrice: 25000 }], customerId: 'ali', discount: 1000, paid: 10000, paymentType: 'Credit' }));
  // One sale returned in full and one cancelled leave nothing in the figures.
  const returned = await db.tx((tx) => checkoutSale(tx, { items: [{ productId: 'cable', qty: 3, unitPrice: 3000 }], discount: 0, paid: 9000, paymentType: 'Cash' }));
  await db.tx((tx) => returnSale(tx, returned, [{ saleItemId: db.where('saleItems', 'saleId', returned)[0]!.id, qty: 3 }]));
  const cancelled = await db.tx((tx) => checkoutSale(tx, { items: [{ productId: 'cable', qty: 1, unitPrice: 3000 }], discount: 0, paid: 3000, paymentType: 'Cash' }));
  await db.tx((tx) => reverse(tx, cancelled, 'sale'));
  expect(stock()).toEqual([3, 26]);

  // Repair for 300.00 with a screen, 50.00 at receiving and 200.00 at delivery.
  const repairId = await db.tx((tx) => receiveRepair(tx, { customerName: 'Omar', device: 'iPhone', issue: 'screen', estimatedCost: 30000, paidAtReceive: 5000 }));
  await db.tx((tx) => addRepairPart(tx, { repairId, productId: 'screen', qty: 1, unitPrice: 25000 }));
  expect(await db.tx((tx) => deliverRepair(tx, { repairId, finalCost: 30000, discount: 0, paidAtDelivery: 20000 }))).toBe(5000);

  await db.tx((tx) => void addService(tx, { category: 'telelink', provider: 'telelink', amount: 10000, profit: 200 }));
  await db.tx((tx) => void addService(tx, { category: 'electricity', provider: 'electricity', amount: 20000 }));
  await db.tx((tx) => void addSideRevenue(tx, { category: 'x', description: 'setup', amount: 1500 }));

  // Debts: Ali 140.00 and Omar 50.00, then Ali pays 40.00.
  await db.tx((tx) => payDebts(tx, { customerId: 'ali', amount: 4000 }));
  expect(openDebtGroups(db).map((g) => g.total).sort()).toEqual([10000, 5000]);
  // Paying a debt leaves the stored balance as it was, as in the original. No screen shows that number.
  expect(db.get('customers', 'ali')!.balance).toBe(14000);

  const day = today();
  expect(salesSummary(db, day)).toEqual({ total: 55000, count: 2, cash: 31000, card: 0, transfer: 0, credit: 24000 });
  expect(profitBreakdown(db, day)).toMatchObject({ salesBeforeDiscount: 56000, discounts: 1000, netSales: 55000, costOfGoods: 32400, salesProfit: 22600, servicesProfit: 300, purchaseDiscounts: 500, repairsProfit: 15000, sideRevenue: 1500, totalProfit: 23400 });
  expect(dashboard(db, day)).toMatchObject({ orders: 2, sales: 55000, repairs: 1, repairsProfit: 15000, totalProfit: 39900 });
  expect(allProfits(db, day)).toBe(22600 + 300 + 500 + 15000 + 1500);
  expect(stock()).toEqual([2, 26]);
  expect(withdrawnCapital(db, day)).toBeGreaterThan(0);

  await db.tx((tx) => saveDailyInventory(tx, { day: new Date(), provider: 'telelink', opening: 50000, closing: 40000 }));
  expect(serviceTotals(db, new Date()).get('telelink')).toEqual({ sales: 10000, profit: 200 });
});
