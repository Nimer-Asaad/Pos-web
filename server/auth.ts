import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import type { Pool } from 'pg';

const derive = promisify<string, Buffer, number, { N: number; r: number; p: number; maxmem: number }, Buffer>(scrypt);
const COST = { N: 2 ** 16, r: 8, p: 1, maxmem: 2 ** 27 };
const SESSION_DAYS = 30;
export const MIN_PASSWORD = 8;

export type User = { id: string; name: string };

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt, 32, COST)).toString('base64')}`;
}

async function matches(password: string, stored: string) {
  const [salt = '', hash = ''] = stored.split(':');
  const wanted = Buffer.from(hash, 'base64');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64'), wanted.length, COST), wanted);
}

/** Checked when the name does not exist, so that takes as long as a wrong password. */
const nobody = hashPassword(randomBytes(16).toString('hex'));

/** Only a hash of the token is stored: a stolen backup signs nobody in. */
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function signIn(pool: Pool, name: string, password: string): Promise<{ user: User; token: string } | null> {
  const { rows } = await pool.query<User & { password: string }>('select id, name, password from pos_users where lower(name) = lower($1)', [name.trim()]);
  const found = rows[0];
  const ok = await matches(password, found?.password ?? (await nobody));
  if (!found || !ok) return null;
  const token = randomBytes(32).toString('base64url');
  await pool.query('delete from pos_sessions where expires_at < now()');
  await pool.query(`insert into pos_sessions values ($1, $2, now() + interval '${SESSION_DAYS} days')`, [tokenHash(token), found.id]);
  return { user: { id: found.id, name: found.name }, token };
}

/** Whose session this is. Using the program keeps the session alive. */
export async function whoIs(pool: Pool, token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const { rows } = await pool.query<User & { ageing: boolean }>(
    `select u.id, u.name, s.expires_at < now() + interval '${SESSION_DAYS - 1} days' as ageing
     from pos_sessions s join pos_users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [tokenHash(token)]);
  const found = rows[0];
  if (!found) return null;
  if (found.ageing) await pool.query(`update pos_sessions set expires_at = now() + interval '${SESSION_DAYS} days' where token_hash = $1`, [tokenHash(token)]);
  return { id: found.id, name: found.name };
}

export const signOut = (pool: Pool, token: string | undefined) => (token ? pool.query('delete from pos_sessions where token_hash = $1', [tokenHash(token)]) : undefined);

export const cookieMaxAge = SESSION_DAYS * 86_400;
