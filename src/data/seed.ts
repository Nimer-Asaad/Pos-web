import { uuid } from '@/core/uuid';
import { addProductWithStock } from '@/domain/products';
import type { Tx } from './store';

const demo = [
  ['شاشة سامسونج / Samsung Screen', 'Screens', 25000, 18000, 10],
  ['بطارية آيفون 13 / iPhone 13 Battery', 'Batteries', 15000, 12000, 15],
  ['سماعة بلوتوث / Bluetooth Headset', 'Accessories', 8000, 5000, 20],
  ['كفر حماية / Protective Case', 'Accessories', 3000, 1500, 50],
  ['شاحن سريع / Fast Charger', 'Chargers', 5000, 3000, 30],
] as const;

/** What the original puts in an empty database the first time it opens. */
export function seedDemo(tx: Tx) {
  if (tx.all('products').length) return;
  const createdAt = Date.now();
  for (const [name, category, sellPrice, costPrice, qty] of demo) addProductWithStock(tx, { id: uuid(), name, category, sellPrice, costPrice, qty, trackImei: false, createdAt });
  tx.insert('customers', { id: uuid(), name: 'عميل تجريبي / Demo Customer', phone: '0501234567', createdAt });
}

const samples: [string, string, string, number, number, number][] = [
  ['USB-C 25W Charger', 'CHG-25W', 'Chargers', 1999, 1100, 40],
  ['USB-C 45W Charger', 'CHG-45W', 'Chargers', 2999, 1700, 25],
  ['USB-C to USB-C Cable 1m', 'CBL-C2C-1M', 'Cables', 999, 450, 60],
  ['Lightning Cable 1m', 'CBL-LTN-1M', 'Cables', 1299, 600, 55],
  ['Micro-USB Cable 1m', 'CBL-MIC-1M', 'Cables', 699, 300, 70],
  ['Wireless Earbuds Basic', 'EAR-TWS-BASIC', 'Earbuds', 2999, 1800, 35],
  ['Wired Earbuds', 'EAR-WIRED', 'Earbuds', 899, 400, 80],
  ['Over-Ear Headphones', 'HD-OVER', 'Headphones', 4999, 3000, 20],
  ['Bluetooth On-Ear', 'HD-ON', 'Headphones', 3799, 2400, 22],
  ['iPhone 11 Screen', 'SCR-IP11', 'Screens', 8999, 6500, 12],
  ['Galaxy S20 Screen', 'SCR-S20', 'Screens', 9499, 6800, 10],
  ['USB-C Charging Port', 'PORT-USBC', 'Charging Ports', 2499, 1400, 30],
  ['Lightning Charging Port', 'PORT-LTN', 'Charging Ports', 2699, 1500, 28],
  ['iPhone 13 Case', 'CASE-IP13', 'Cases', 1599, 700, 45],
  ['Galaxy S21 Case', 'CASE-S21', 'Cases', 1499, 650, 40],
  ['Universal TPU Case', 'CASE-TPU', 'Cases', 999, 400, 75],
  ['Screen Protector 2-Pack', 'ACC-SP-2P', 'Accessories', 899, 300, 90],
  ['SIM Tray Tool', 'ACC-SIM', 'Accessories', 299, 50, 100],
  ['Car Vent Mount', 'ACC-CAR', 'Accessories', 1299, 500, 32],
  ['Power Bank 10000mAh', 'ACC-PB10K', 'Accessories', 3499, 2200, 18],
];

/** The "sample data" button in the settings. */
export function addSamples(tx: Tx) {
  const createdAt = Date.now();
  for (const [name, barcode, category, sellPrice, costPrice, qty] of samples) tx.insert('products', { id: uuid(), name, barcode, category, sellPrice, costPrice, qty, trackImei: false, createdAt });
}
