import { fireEvent, render, screen } from '@testing-library/react-native';

import App from '../App';

// The rail shows in landscape only.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1366, height: 768, scale: 1, fontScale: 1 }),
}));

test('opens in Arabic, shows the 14 screens and the orders and switches language', async () => {
  await render(<App />);
  expect(await screen.findByText('نظام نقطة البيع')).toBeTruthy();
  expect(screen.getAllByTestId(/^nav-/)).toHaveLength(15);

  await fireEvent.press(screen.getByTestId('nav-customers'));
  expect(screen.getByTestId('nav-customers').props['aria-selected'] ?? screen.getByTestId('nav-customers').props.accessibilityState?.selected).toBe(true);

  await fireEvent.press(screen.getByLabelText('اللغة'));
  await fireEvent.press(await screen.findByLabelText('English'));
  expect(await screen.findByText('POS System')).toBeTruthy();
});
