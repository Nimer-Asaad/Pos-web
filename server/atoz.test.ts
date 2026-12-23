import { combine } from './atoz';

const item = (n: number, price: number, more = {}) => ({
  uid: `${Buffer.from(`${n}`).toString('base64')}?store=ar`, sku: `S${n}`, name: `raw ${n}`, stock_status: 'IN_STOCK',
  price_range: { minimum_price: { final_price: { value: price, currency: 'ILS' } } }, small_image: { url: `https://site/${n}.jpg?store=ar` }, categories: null, ...more,
});

test('every colour and model becomes its own item, with the wholesale price beside the public one', () => {
  const list = (part: number) => [
    item(1, 80 * part, { name: ' Battery  AA ', categories: [{ name: 'Mobile', url_path: 'b/m', level: 3, position: 0 }, { name: ' Devices', url_path: 'd', level: 2, position: 0 }, { name: 'Batteries', url_path: 'd/b', level: 3, position: 0 }] }),
    item(2, 20 * part, {
      name: 'Case', configurable_options: [{ attribute_code: 'color', label: 'Colour', position: 1 }, { attribute_code: 'model', label: 'Model', position: 0 }],
      variants: [3, 4].map((n) => ({ attributes: [{ code: 'color', label: 'Red' }, { code: 'model', label: ` A${n}` }], product: item(n, 14.55 * part) })),
    }),
    item(5, 9),
  ];
  const entries = combine(list(1), list(0.5).slice(0, 2));
  expect(entries.map((e) => [e.id, e.name, e.sell, e.cost, e.card])).toEqual([
    ['atoz-1', 'Battery AA', 8000, 4000, 'atoz-1'],
    ['atoz-3', 'Case - A3 - Red', 1455, 728, 'atoz-2'],
    ['atoz-4', 'Case - A4 - Red', 1455, 728, 'atoz-2'],
  ]);
  expect(entries[0]).toMatchObject({ category: 'Devices', subcategory: 'Batteries', image: 'https://site/1.jpg', options: [], choice: [] });
  expect(entries[1]).toMatchObject({ category: 'متنوع', options: ['Model', 'Colour'], choice: ['A3', 'Red'] });
});
