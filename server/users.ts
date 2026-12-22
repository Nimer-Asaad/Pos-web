import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

import { hashPassword, MIN_PASSWORD } from './auth.ts';
import { connect, prepare } from './database.ts';

const USAGE = 'Usage: users add <name> | password <name> | remove <name> | list';

async function askPassword() {
  const lines = createInterface({ input: process.stdin });
  process.stdout.write(`Password (${MIN_PASSWORD} characters or more, shown while typing): `);
  const { value } = await lines[Symbol.asyncIterator]().next();
  lines.close();
  const password = String(value ?? '');
  if (password.length < MIN_PASSWORD) throw new Error(`The password needs ${MIN_PASSWORD} characters or more`);
  return hashPassword(password);
}

const pool = connect();
try {
  await prepare(pool);
  const [command, ...words] = process.argv.slice(2);
  const name = words.join(' ').trim();
  if (command === 'list') {
    for (const u of (await pool.query<{ name: string }>('select name from pos_users order by created_at')).rows) console.log(u.name);
  } else if (!name) {
    throw new Error(USAGE);
  } else if (command === 'add') {
    const { rowCount } = await pool.query('select 1 from pos_users where lower(name) = lower($1)', [name]);
    if (rowCount) throw new Error(`${name} already exists`);
    await pool.query('insert into pos_users (id, name, password) values ($1, $2, $3)', [randomUUID(), name, await askPassword()]);
    console.log(`Added ${name}`);
  } else if (command === 'password' || command === 'remove') {
    const { rows } = await pool.query<{ id: string }>('select id from pos_users where lower(name) = lower($1)', [name]);
    if (!rows[0]) throw new Error(`${name} does not exist`);
    if (command === 'remove') await pool.query('delete from pos_users where id = $1', [rows[0].id]);
    else {
      await pool.query('update pos_users set password = $2 where id = $1', [rows[0].id, await askPassword()]);
      // Whoever knew the old password is signed out everywhere.
      await pool.query('delete from pos_sessions where user_id = $1', [rows[0].id]);
    }
    console.log(command === 'remove' ? `Removed ${name}` : `New password for ${name}`);
  } else {
    throw new Error(USAGE);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
