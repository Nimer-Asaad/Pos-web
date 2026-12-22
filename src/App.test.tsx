import { render, screen } from '@testing-library/react-native';

import App from '../App';

test('the app starts', async () => {
  await render(<App />);
  expect(screen.getByText('نظام نقطة البيع')).toBeTruthy();
});
