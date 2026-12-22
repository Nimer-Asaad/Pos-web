import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { LoginScreen } from './LoginScreen';
import { useAccount } from './session';

const mockAuth = { signInWithPassword: jest.fn(), onAuthStateChange: jest.fn() };
jest.mock('@/data/db', () => ({ supabase: { get auth() { return mockAuth; } } }));

test('a wrong password is said, and the program stays closed', async () => {
  mockAuth.signInWithPassword.mockResolvedValue({ error: { status: 400 } });
  await render(<LoginScreen />);
  await fireEvent.press(screen.getByTestId('login-submit'));
  expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('login-email'), ' a@b.c ');
  await fireEvent.changeText(screen.getByTestId('login-password'), 'test');
  await fireEvent.press(screen.getByTestId('login-submit'));
  expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.c', password: 'test' });
  expect(await screen.findByText('البريد أو كلمة المرور غير صحيحة')).toBeTruthy();
});

test('follows who is signed in, and a renewed token is not a new person', async () => {
  let tell!: (event: string, session: unknown) => void;
  mockAuth.onAuthStateChange.mockImplementation((cb: typeof tell) => { tell = cb; return { data: { subscription: { unsubscribe() {} } } }; });
  const seen: unknown[] = [];
  function Probe() {
    const account = useAccount();
    if (seen.at(-1) !== account || !seen.length) seen.push(account);
    return null;
  }
  await render(<Probe />);
  for (const user of [null, { id: '1', email: 'a' }, { id: '1', email: 'a' }, null]) await act(async () => tell('x', user && { user }));
  expect(seen).toEqual([undefined, null, { id: '1', email: 'a' }, null]);
});
