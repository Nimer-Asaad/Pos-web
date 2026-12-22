import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { makeCall } from '@/data/api';
import { ServerBackend } from '@/data/backends/server';
import { embedImages } from './images';
import { compare, type Comparison, move } from './move';
import { readSource } from './source';

const REPORT = 'migration-report.md';

function report(o: { folder: string; pushed: boolean; rows: Comparison[]; images: { moved: number; missing: string[] }; errors: string[]; notes: string[] }) {
  const list = (title: string, items: string[]) => (items.length ? [`## ${title}`, ...items.map((i) => `- ${i}`), ''] : []);
  const sums = (c: Comparison) => Object.entries(c.from.sums).map(([k, v]) => `${k} ${v}${c.to.sums[k] === v ? '' : ` ≠ ${c.to.sums[k]}`}`).join(', ');
  return [
    '# تقرير نقل البيانات', '',
    `- المصدر: \`${o.folder}\``,
    `- النوع: ${o.pushed ? 'نقل فعلي، والمقارنة مع ما انحفظ في القاعدة الجديدة' : 'تجربة قراءة فقط، لم يُكتب شيء'}`,
    `- النتيجة: ${o.errors.length ? 'فيه مشاكل، انظر تحت' : o.rows.every((r) => r.same) ? 'كل الجداول متطابقة' : 'فيه جداول غير متطابقة'}`,
    `- الصور: ${o.images.moved} انتقلت، ${o.images.missing.length} غير موجودة`, '',
    ...list('مشاكل تمنع النقل', o.errors), ...list('ملاحظات', o.notes), ...list('صور غير موجودة', o.images.missing),
    '## الجداول', '', '| الجدول | قبل | بعد | المجاميع | متطابق |', '|---|---|---|---|---|',
    ...o.rows.map((c) => `| ${c.table} | ${c.from.rows} | ${c.to.rows} | ${sums(c)} | ${c.same ? 'نعم' : '**لا**'} |`), '',
  ].join('\n');
}

async function connect() {
  const server = process.env.POS_SERVER?.replace(/\/+$/, '');
  const name = process.env.POS_USER;
  const password = process.env.POS_PASSWORD;
  if (!server || !name || !password) throw new Error('--push needs POS_SERVER, POS_USER and POS_PASSWORD in .env');
  const { protocol, hostname } = new URL(server);
  if (protocol !== 'https:' && hostname !== 'localhost') throw new Error('POS_SERVER must start with https://');
  const response = await fetch(`${server}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password }) });
  const cookie = response.headers.getSetCookie()[0]?.split(';')[0];
  if (!response.ok || !cookie) throw new Error(`Could not sign in to ${server} (${response.status})`);
  return new ServerBackend(makeCall(`${server}/api`, { cookie }));
}

async function main() {
  const [folder] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const push = process.argv.includes('--push');
  if (!folder) throw new Error('Usage: npm run migrate -- <backup folder> [--push]');

  const source = await readSource(folder);
  const images = await embedImages(source.tables.products, folder);
  let rows = compare(source, source.tables);
  const clean = !source.errors.length && rows.every((r) => r.same);
  if (push && clean) {
    const moved = await move(source.tables, await connect(), (done, of) => console.log(`${done} / ${of}`));
    rows = compare(source, moved.rows);
  }
  await writeFile(REPORT, report({ folder: path.resolve(folder), pushed: push && clean, rows, images, errors: source.errors, notes: source.notes }));
  console.log(`${rows.reduce((n, r) => n + r.to.rows, 0)} rows, ${source.errors.length} problems. See ${REPORT}`);
  if (!clean || !rows.every((r) => r.same)) process.exitCode = 1;
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
