/** Where the shop's server answers, set when the program is built. Empty means the data stays on this computer. */
const base = process.env.EXPO_PUBLIC_API ?? '';
export const hasServer = base !== '';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export type Call = (path: string, body?: object) => Promise<unknown>;

/** GET without a body, POST with one. Signing in is kept in a cookie that scripts cannot read. */
export const makeCall = (url: string, headers: Record<string, string> = {}): Call => async (path, body) => {
  const response = await fetch(`${url}/${path}`, body ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers });
  const answer = (await response.json().catch(() => null)) as { error?: string } | null;
  // Without JSON it was something in between that answered, such as the proxy while the server restarts.
  if (!response.ok || answer === null) throw new ApiError(response.ok ? 502 : response.status, answer?.error ?? `HTTP ${response.status}`);
  return answer;
};

const listeners = new Set<() => void>();
/** Called when the server says this device is not signed in any more. */
export function onSignedOut(cb: () => void) {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

let online = true;
const watchers = new Set<() => void>();
/** Whether the last request reached the server. */
export const isOnline = () => online;
export function onOnline(cb: () => void) {
  watchers.add(cb);
  return () => void watchers.delete(cb);
}
function setOnline(now: boolean) {
  if (now === online) return;
  online = now;
  watchers.forEach((w) => w());
}

const plain = makeCall(base);
export const call: Call = async (path, body) => {
  try {
    const answer = await plain(path, body);
    setOnline(true);
    return answer;
  } catch (e) {
    // Anything but an answer of the server itself means it was not reached.
    setOnline(e instanceof ApiError && ![502, 503, 504].includes(e.status));
    if (e instanceof ApiError && e.status === 401 && path !== 'login') listeners.forEach((l) => l());
    throw e;
  }
};

/** Calls back whenever another device saved something. The browser reconnects by itself. */
export function listen(cb: () => void): () => void {
  if (typeof EventSource === 'undefined') return () => {};
  const events = new EventSource(`${base}/watch`);
  events.onmessage = cb;
  events.onopen = () => setOnline(true);
  events.onerror = () => setOnline(false);
  return () => events.close();
}
