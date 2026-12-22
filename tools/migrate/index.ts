import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { createClient } from '@supabase/supabase-js';

import { SupabaseBackend } from '@/data/backends/supabase';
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
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.POS_EMAIL;
  const password = process.env.POS_PASSWORD;
  if (!url || !key || !email || !password) throw new Error('--push needs EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, POS_EMAIL and POS_PASSWORD in .env');
  const client = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return new SupabaseBackend(client);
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
