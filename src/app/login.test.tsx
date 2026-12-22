import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ApiError, call } from '@/data/api';
import { LoginScreen } from './LoginScreen';
import { findAccount, useSession } from './session';

let mockSignedOut: () => void;
jest.mock('@/data/api', () => ({
  ...jest.requireActual('@/data/api'),
  hasServer: true,
  call: jest.fn(),
  onSignedOut: (cb: () => void) => { mockSignedOut = cb; },
}));
const answer = jest.mocked(call);
const account = () => useSession.getState().account;

test('a wrong password is said, and the program stays closed', async () => {
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByTestId('login-submit'));
  expect(answer).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('login-name'), ' ali ');
  await fireEvent.changeText(screen.getByTestId('login-password'), 'test');
  answer.mockRejectedValueOnce(new ApiError(401, ''));
  await fireEvent.press(screen.getByTestId('login-submit'));
  expect(answer).toHaveBeenCalledWith('login', { name: 'ali', password: 'test' });
  expect(await screen.findByText('الاسم أو كلمة المرور غير صحيحة')).toBeTruthy();
  expect(account()).toBeUndefined();
  answer.mockRejectedValueOnce(new ApiError(429, ''));
  await fireEvent.press(screen.getByTestId('login-submit'));
  expect(await screen.findByText(/انتظر ربع ساعة/)).toBeTruthy();
});

test('an unreachable server is not the same as being signed out', async () => {
  answer.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(findAccount()).rejects.toThrow('Failed to fetch');
  expect(account()).toBeUndefined();
  answer.mockResolvedValueOnce({ id: '1', name: 'ali' });
  await findAccount();
  expect(account()).toEqual({ id: '1', name: 'ali' });
  await act(async () => mockSignedOut());
  expect(account()).toBeNull();
});
