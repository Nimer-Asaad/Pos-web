import { fireEvent, render, screen } from '@testing-library/react-native';

import { ApiError, call } from '@/data/api';
import { OverlayHost } from '@/ui/overlay';
import { type Card, pick, useBasket, useCatalog } from './catalog';
import { StoreScreen } from './StoreScreen';

jest.mock('@/data/api', () => ({ ...jest.requireActual('@/data/api'), call: jest.fn() }));
const server = jest.mocked(call);

const one = (id: string, name: string, category: string, price: number | null): Card => ({ id, name, category, subcategory: category, image: null, options: [], items: [{ id, price, image: null, available: true, choice: [] }] });
const cover: Card = {
  id: 'c', name: 'كفر سيليكون', category: 'كفرات', subcategory: 'كفرات', image: null, options: ['الموديل', 'اللون'],
  items: [['A22', 'أسود', 2000], ['A22', 'أحمر', 2500], ['A54', 'أحمر', 3000]].map(([model, color, price]) => ({ id: `${model}-${color}`, price: price as number, image: null, available: color !== 'أسود', choice: [model as string, color as string] })),
};
const cards = [one('1', 'شاحن سريع', 'شواحن', 5000), cover, one('3', 'شاحن سيارة', 'سيارة', null)];

test('only choices that exist are offered, and the ones for sale come first', () => {
  expect(pick(cover, [])).toEqual({ item: cover.items[1], values: [['A22', 'A54'], ['أسود', 'أحمر']] });
  expect(pick(cover, ['A54', 'أسود'])).toEqual({ item: cover.items[2], values: [['A22', 'A54'], ['أحمر']] });
});

test('a visitor finds a product, chooses its kind and orders it', async () => {
  server.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(cards);
  const onSignIn = jest.fn();
  await render(<><StoreScreen onSignIn={onSignIn} /><OverlayHost /></>);
  await fireEvent.press(await screen.findByLabelText('إعادة محاولة'));
  expect(await screen.findByText('من ₪25.00')).toBeTruthy();
  const ids = () => screen.getAllByTestId(/^card-/).map((n) => n.props.testID);
  await fireEvent.changeText(screen.getByTestId('store-search'), 'سيارة شاحن');
  expect(ids()).toEqual(['card-3']);
  await fireEvent.changeText(screen.getByTestId('store-search'), 'A54');
  expect(ids()).toEqual(['card-c']);
  await fireEvent.changeText(screen.getByTestId('store-search'), '');
  await fireEvent.press(screen.getByLabelText('كفرات'));
  expect(ids()).toEqual(['card-c']);

  await fireEvent.press(screen.getByTestId('card-c'));
  await fireEvent.press(screen.getByLabelText('A54'));
  expect(screen.getByTestId('item-price').props.children).toBe('₪30.00');
  await fireEvent.press(screen.getByLabelText('أكثر'));
  await fireEvent.press(screen.getByTestId('add-to-basket'));
  expect(useBasket.getState().qty).toEqual({ 'A54-أحمر': 2 });

  await fireEvent.press(screen.getByTestId('open-basket'));
  await fireEvent.press(screen.getByTestId('basket-next'));
  for (const [field, text] of [['name', 'سامي'], ['phone', '0599123456'], ['address', 'نابلس']]) await fireEvent.changeText(screen.getByTestId(`buyer-${field}`), text!);
  server.mockRejectedValueOnce(new ApiError(409, ''));
  await fireEvent.press(screen.getByTestId('order-send'));
  expect(await screen.findByText(/تغيّر سعر/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('basket-next'));
  server.mockResolvedValueOnce({ id: 7, total: 6000 });
  await fireEvent.press(screen.getByTestId('order-send'));
  expect(await screen.findByTestId('order-number')).toBeTruthy();
  expect(server).toHaveBeenLastCalledWith('order', expect.objectContaining({ name: 'سامي', total: 6000, items: [{ id: 'A54-أحمر', qty: 2 }] }));
  expect(useBasket.getState().qty).toEqual({});
  await fireEvent.press(screen.getByTestId('store-sign-in'));
  expect(onSignIn).toHaveBeenCalled();
  expect(useCatalog.getState().cards).toHaveLength(3);
});
