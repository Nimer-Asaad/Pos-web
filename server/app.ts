import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';

import type { Pool } from 'pg';

import { cookieMaxAge, signIn, signOut, whoIs } from './auth.ts';

const MAX_BODY = 32 * 1024 * 1024;
const MAX_PAGE = 5000;
const HEARTBEAT_MS = 25_000;
const COOKIE = 'pos_session';
/** Wrong passwords allowed from one address before it has to wait. */
const TRIES = 10;
const TRIES_MS = 15 * 60_000;
/** The code pos_push refuses with when a row changed meanwhile. */
const CONFLICT = 'P0409';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json',
  '.ico': 'image/x-icon', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2',
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(res: ServerResponse, status: number, body: unknown = {}) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  // Another site's form cannot send this type, so it cannot act in the name of someone signed in here.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'JSON only');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    if ((size += chunk.length) > MAX_BODY) throw new HttpError(413, 'Too large');
    chunks.push(chunk);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Falls through to the same answer.
  }
  throw new HttpError(400, 'Bad JSON');
}

const tokenOf = (req: IncomingMessage) => req.headers.cookie?.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
/** Only the proxy in front reaches this server, and it writes the last entry itself. */
const addressOf = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() || req.socket.remoteAddress || '';

function setCookie(req: IncomingMessage, res: ServerResponse, token: string, maxAge: number) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('set-cookie', `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}

/** The shop's server: the program's files, signing in, and the data for whoever signed in. */
export function createApp(pool: Pool, webFolder: string) {
  const watchers = new Map<ServerResponse, string | undefined>();
  const failures = new Map<string, { count: number; until: number }>();

  async function login(req: IncomingMessage, res: ServerResponse) {
    const { name, password } = await readJson(req);
    if (typeof name !== 'string' || typeof password !== 'string' || password.length > 1000) throw new HttpError(400, 'name and password');
    const now = Date.now();
    for (const [k, v] of failures) if (v.until < now) failures.delete(k);
    const address = addressOf(req);
    // Counted before the check, so many guesses sent at once count as well.
    const entry = failures.get(address) ?? { count: 0, until: now + TRIES_MS };
    if (entry.count >= TRIES) throw new HttpError(429, 'Too many tries');
    entry.count++;
    failures.set(address, entry);
    const session = await signIn(pool, name, password);
    if (!session) throw new HttpError(401, 'Wrong name or password');
    failures.delete(address);
    setCookie(req, res, session.token, cookieMaxAge);
    send(res, 200, session.user);
  }

  function watch(req: IncomingMessage, res: ServerResponse) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }).write(':\n\n');
    watchers.set(res, tokenOf(req));
    res.on('close', () => watchers.delete(res));
  }

  const heartbeat = setInterval(() => watchers.forEach((_token, res) => res.write(':\n\n')), HEARTBEAT_MS);

  async function api(route: string, req: IncomingMessage, res: ServerResponse) {
    if (route === 'POST /api/login') return login(req, res);
    if (route === 'GET /api/health') return void send(res, 200, (await pool.query('select rev from pos_meta')).rows[0]);
    const token = tokenOf(req);
    const user = await whoIs(pool, token);
    if (!user) throw new HttpError(401, 'Sign in first');
    switch (route) {
      case 'GET /api/me':
        setCookie(req, res, token!, cookieMaxAge);
        return send(res, 200, user);
      case 'POST /api/logout':
        await signOut(pool, token);
        for (const [open, its] of watchers) if (its === token) open.end();
        setCookie(req, res, '', 0);
        return send(res, 200);
      case 'GET /api/watch':
        return watch(req, res);
      case 'POST /api/pull': {
        const { since, page } = await readJson(req);
        if (!Number.isSafeInteger(since) || !Number.isSafeInteger(page) || (page as number) < 1 || (page as number) > MAX_PAGE) throw new HttpError(400, 'since and page');
        const { rows } = await pool.query<{ changes: string }>('select pos_pull($1, $2)::text as changes', [since, page]);
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(rows[0]!.changes);
        return;
      }
      case 'POST /api/push': {
        const { ops } = await readJson(req);
        if (!Array.isArray(ops)) throw new HttpError(400, 'ops');
        const { rows } = await pool.query<{ saved: unknown }>('select pos_push($1) as saved', [JSON.stringify(ops)]);
        send(res, 200, rows[0]!.saved);
        watchers.forEach((_token, open) => open.write('data: changed\n\n'));
        return;
      }
      default:
        throw new HttpError(404, 'Not found');
    }
  }

  async function file(pathname: string, req: IncomingMessage, res: ServerResponse) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'GET only');
    let name = path.join(webFolder, path.normalize(pathname));
    let info = name.startsWith(webFolder + path.sep) ? await stat(name).catch(() => null) : null;
    if (!info?.isFile()) {
      if (path.extname(pathname)) throw new HttpError(404, 'Not found');
      name = path.join(webFolder, 'index.html');
      info = await stat(name);
    }
    // Built files carry a hash in their name; index.html must always be the newest.
    const cache = pathname.startsWith('/_expo/') || pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream', 'content-length': info.size, 'cache-control': cache });
    if (req.method === 'HEAD') return void res.end();
    createReadStream(name).on('error', () => res.destroy()).pipe(res);
  }

  const server = createServer((req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'no-referrer');
    void (async () => {
      const { pathname } = new URL(req.url ?? '/', 'http://x');
      if (pathname.startsWith('/api/')) await api(`${req.method} ${pathname}`, req, res);
      else await file(decodeURIComponent(pathname), req, res);
    })().catch((e: Error & { code?: string }) => {
      const status = e instanceof HttpError ? e.status : e.code === CONFLICT ? 409 : e instanceof URIError || e instanceof TypeError ? 400 : 500;
      if (status === 500) console.error(e);
      if (res.headersSent) return res.destroy();
      send(res, status, { error: status === 500 ? 'Server error' : e.message });
    });
  });
  server.on('close', () => clearInterval(heartbeat));
  return server;
}
