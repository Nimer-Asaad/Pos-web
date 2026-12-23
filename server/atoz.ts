import { createHash } from 'node:crypto';
import { access, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';

import type { Pool } from 'pg';

import { connect, prepare } from './database.ts';

/**
 * Copies the products of the supplier A to Z (atoz.ps) into the stock and the shop, with their pictures.
 * The selling price is the one the site shows everybody; the cost is the wholesale price of the shop's own account there.
 * Can run again at any time: it adds what is new and follows price changes, and leaves alone what the shop itself changed.
 */
const SITE = process.env.ATOZ_SITE ?? 'https://atoz.ps';
const SUPPLIER = 'atoz';
const PAGE = 50;
const BATCH = 500;
const TRIES = 4;
const REQUEST_MS = 60_000;
const IMAGE_WIDTH = 640;

const PRICE = 'price_range{minimum_price{final_price{value currency}}} small_image{url}';
const QUERY = `query($page:Int!){products(filter:{},pageSize:${PAGE},currentPage:$page){total_count items{uid sku name stock_status ${PRICE} categories{name url_path level position}
  ... on ConfigurableProduct{configurable_options{attribute_code label position} variants{attributes{code label} product{uid sku name stock_status ${PRICE}}}}}}}`;

type SiteItem = {
  uid: string; sku: string; name: string; stock_status: string;
  price_range: { minimum_price: { final_price: { value: number; currency: string } } };
  small_image: { url: string | null } | null;
};
type SiteProduct = SiteItem & {
  categories: { name: string; url_path: string; level: number; position: number | null }[] | null;
  configurable_options?: { attribute_code: string; label: string; position: number | null }[];
  variants?: { attributes: { code: string; label: string }[]; product: SiteItem | null }[];
};
export type Entry = {
  id: string; name: string; sku: string; sell: number; cost: number; available: boolean; image: string | null;
  card: string; cardName: string; cardImage: string | null; category: string; subcategory: string; options: string[]; choice: string[];
};

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

async function retry<T>(job: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await job();
    } catch (e) {
      if (i === TRIES || e instanceof Refused) throw e;
      await sleep(1000 * 2 ** i);
    }
  }
}

/** The site understood and said no; asking again gives the same answer. */
class Refused extends Error {}

async function ask<T>(query: string, variables: object, token?: string): Promise<T> {
  const response = await fetch(`${SITE}/api/graphql`, {
    method: 'POST', signal: AbortSignal.timeout(REQUEST_MS),
    headers: { 'content-type': 'application/json', store: 'ar', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ query, variables }),
  });
  const answer = (await response.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (answer?.errors?.length) throw new Refused(answer.errors.map((e) => e.message).join('; '));
  if (!response.ok || !answer?.data) throw new Error(`${SITE} answered ${response.status}`);
  return answer.data;
}

async function signIn(mobile: string, password: string) {
  const number = `972${mobile.replace(/\D/g, '').replace(/^(00)?972/, '').replace(/^0+/, '')}`;
  const { customLoginCustomer: made } = await retry(() => ask<{ customLoginCustomer: { customer_token: string } | null }>(
    'mutation($input:CustomerLoginInput!){customLoginCustomer(input:$input){customer_token}}', { input: { mobile_number: number, password, provider: 'Mobile' } }));
  if (!made?.customer_token) throw new Error('A to Z did not accept the number and password');
  return made.customer_token;
}

/** Runs `job` on all of `list`, a few at a time, and keeps the order. */
async function each<A, B>(list: A[], atOnce: number, job: (a: A) => Promise<B>): Promise<B[]> {
  const out: B[] = [];
  let next = 0;
  await Promise.all([...Array(atOnce)].map(async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await job(list[i]!);
    }
  }));
  return out;
}

async function readAll(token?: string) {
  const page = (n: number) => retry(() => ask<{ products: { total_count: number; items: SiteProduct[] } }>(QUERY, { page: n }, token)).then((d) => d.products);
  const first = await page(1);
  const rest = await each([...Array(Math.ceil(first.total_count / PAGE) - 1)].map((_, i) => i + 2), 3, page);
  const products = [first, ...rest].flatMap((p) => p.items);
  // Half a list would take the other half out of the shop.
  if (products.length < first.total_count) throw new Error(`A to Z sent ${products.length} products out of ${first.total_count}. Nothing was changed; run it again.`);
  return products;
}

/** The number in "MzIyMjQ=?store=ar" stays the same when the name or code changes. */
const idOf = (p: SiteItem) => `${SUPPLIER}-${Buffer.from(p.uid.split('?')[0]!, 'base64').toString().replace(/\D/g, '')}`;
const imageOf = (p: SiteItem) => p.small_image?.url?.split('?')[0] || null;
const priceOf = (p: SiteItem) => {
  const { value, currency } = p.price_range.minimum_price.final_price;
  if (currency !== 'ILS') throw new Error(`${p.sku} is priced in ${currency}`);
  return Math.round(value * 100);
};

/** The site has a second, half English set of categories; the first top one of a product is from the main set. */
function categoryOf(p: SiteProduct): [string, string] {
  const all = p.categories ?? [];
  const top = all.find((c) => c.level === 2);
  const sub = top && all.find((c) => c.level === 3 && c.url_path.startsWith(`${top.url_path}/`));
  return [clean(top?.name ?? 'متنوع'), clean(sub?.name ?? top?.name ?? 'متنوع')];
}

const itemsOf = (p: SiteProduct): SiteItem[] => (p.variants?.length ? p.variants.flatMap((v) => v.product ?? []) : [p]);

/** Puts the list everybody sees beside the one of the shop's account. */
export function combine(seen: SiteProduct[], mine: SiteProduct[]): Entry[] {
  const cost = new Map(mine.flatMap(itemsOf).map((p) => [p.sku, priceOf(p)]));
  const used = new Set<string>();
  return seen.flatMap((p) => {
    const options = [...(p.configurable_options ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const [category, subcategory] = categoryOf(p);
    const card = { card: idOf(p), cardName: clean(p.name), cardImage: imageOf(p), category, subcategory, options: options.map((o) => clean(o.label)) };
    const variants = p.variants?.length ? p.variants.flatMap((v) => (v.product ? [{ item: v.product, attributes: v.attributes }] : [])) : [{ item: p as SiteItem, attributes: [] }];
    return variants.flatMap(({ item, attributes }) => {
      const wholesale = cost.get(item.sku);
      const id = idOf(item);
      if (wholesale === undefined || used.has(id)) return [];
      used.add(id);
      const choice = options.map((o) => clean(attributes.find((a) => a.code === o.attribute_code)?.label ?? ''));
      return [{
        ...card, id, sku: item.sku, sell: priceOf(item), cost: wholesale, image: imageOf(item) ?? card.cardImage, choice,
        name: [card.cardName, ...choice.filter(Boolean)].join(' - '), available: item.stock_status === 'IN_STOCK' && p.stock_status === 'IN_STOCK',
      }];
    });
  });
}

const EXTENSIONS: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' };
const exists = (file: string) => access(file).then(() => true, () => false);

/** Saves the picture under a name made from its address, once. Null when the site does not give it. */
async function savePicture(source: string, folder: string): Promise<string | null> {
  const name = `${SUPPLIER}-${createHash('sha256').update(source).digest('hex').slice(0, 20)}`;
  for (const ext of Object.values(EXTENSIONS)) if (await exists(path.join(folder, `${name}.${ext}`))) return `/api/images/${name}.${ext}`;
  try {
    return await retry(async () => {
      const response = await fetch(`${SITE}/_next/image?${new URLSearchParams({ url: source, w: `${IMAGE_WIDTH}`, q: '75' })}`, { headers: { accept: 'image/webp' }, signal: AbortSignal.timeout(REQUEST_MS) });
      const ext = EXTENSIONS[response.headers.get('content-type')?.split(';')[0] ?? ''];
      if (response.status === 404 || response.status === 400) throw new Refused('no picture');
      if (!response.ok || !ext) throw new Error(`picture: ${response.status}`);
      const file = path.join(folder, `${name}.${ext}`);
      // Under another name until it is whole, so a stop halfway leaves no broken picture.
      await writeFile(`${file}.part`, Buffer.from(await response.arrayBuffer()));
      await rename(`${file}.part`, file);
      return `/api/images/${name}.${ext}`;
    });
  } catch {
    return null;
  }
}

type Known = { id: string; row: Record<string, unknown> & { rev: number; sell_price: number; cost_price: number; image_path: string | null }; list_price: number | null };

/** Everything in one transaction: the shop shows the old list or the new one. */
export async function save(pool: Pool, entries: Entry[], pictures: Map<string, string | null>) {
  const count = { added: 0, changed: 0, gone: 0 };
  const db = await pool.connect();
  const now = new Date().toISOString();
  const pictureOf = (source: string | null) => (source && pictures.get(source)) || null;
  try {
    await db.query('begin');
    // Whoever sells at this moment waits for the end, so no row moves on under this.
    await db.query('select rev from pos_meta where id = 1 for update');
    const push = (ops: unknown[]) => db.query('select pos_push($1)', [JSON.stringify(ops)]);
    if (!(await db.query('select 1 from suppliers where id = $1', [SUPPLIER])).rowCount) {
      await push([{ t: 'suppliers', id: SUPPLIER, rev: 0, row: { name: 'A to Z', created_at: now } }]);
    }
    for (let at = 0; at < entries.length; at += BATCH) {
      const batch = entries.slice(at, at + BATCH);
      const { rows } = await db.query<Known>('select p.id, to_jsonb(p) as row, c.list_price::float8 as list_price from products p left join pos_catalog c on c.product_id = p.id where p.id = any ($1)', [batch.map((e) => e.id)]);
      const known = new Map(rows.map((r) => [r.id, r]));
      const ops: unknown[] = [];
      for (const e of batch) {
        const old = known.get(e.id);
        const picture = pictureOf(e.image);
        if (!old) {
          count.added++;
          ops.push({ t: 'products', id: e.id, rev: 0, row: {
            name: e.name, barcode: e.sku, category: e.subcategory, supplier_id: SUPPLIER, sell_price: e.sell, cost_price: e.cost,
            qty: 0, track_imei: false, image_path: picture, created_at: now,
          } });
          continue;
        }
        const { row, list_price: listed } = old;
        // A price or picture the shop chose itself stays; one that came from here follows the site.
        const next = {
          cost_price: e.cost,
          sell_price: row.sell_price === listed ? e.sell : row.sell_price,
          image_path: picture && (!row.image_path || row.image_path.startsWith(`/api/images/${SUPPLIER}-`)) ? picture : row.image_path,
        };
        if (Object.entries(next).some(([k, v]) => row[k] !== v)) {
          count.changed++;
          ops.push({ t: 'products', id: e.id, rev: row.rev, row: { ...row, ...next } });
        }
      }
      if (ops.length) await push(ops);
      await db.query(
        `insert into pos_catalog select * from jsonb_populate_recordset(null::pos_catalog, $1)
         on conflict (product_id) do update set card_id = excluded.card_id, card_name = excluded.card_name, card_image = excluded.card_image, category = excluded.category,
           subcategory = excluded.subcategory, options = excluded.options, choice = excluded.choice, position = excluded.position, list_price = excluded.list_price,
           image_source = excluded.image_source, available = excluded.available, listed = true`,
        [JSON.stringify(batch.map((e, i) => ({
          product_id: e.id, card_id: e.card, card_name: e.cardName, card_image: pictureOf(e.cardImage), category: e.category, subcategory: e.subcategory,
          options: e.options, choice: e.choice, position: at + i, list_price: e.sell, image_source: e.image, available: e.available, listed: true,
        })))]);
    }
    count.gone = (await db.query('update pos_catalog set listed = false where listed and not product_id = any ($1)', [entries.map((e) => e.id)])).rowCount ?? 0;
    // Also when only the shop's side changed, so visitors get the new list.
    await db.query('update pos_meta set rev = rev + 1 where id = 1');
    await db.query('commit');
    return count;
  } catch (e) {
    await db.query('rollback').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

async function main() {
  const lines = createInterface({ input: process.stdin });
  const input = lines[Symbol.asyncIterator]();
  const answer = async (question: string) => {
    process.stdout.write(question);
    return String((await input.next()).value ?? '').trim();
  };
  const mobile = await answer('A to Z mobile number: ');
  const password = await answer('A to Z password (shown while typing): ');
  lines.close();
  if (!mobile || !password) throw new Error('The number and the password are both needed');

  const folder = path.resolve(process.env.IMAGE_FOLDER ?? 'images');
  await access(folder);
  const pool = connect();
  try {
    await prepare(pool);
    const token = await signIn(mobile, password);
    console.log('Signed in. Reading the products...');
    const seen = await readAll();
    const entries = combine(seen, await readAll(token));
    const all = seen.flatMap(itemsOf).length;
    if (entries.length < all * 0.95) throw new Error(`Only ${entries.length} of ${all} products have a wholesale price. Nothing was changed.`);
    const cheaper = entries.filter((e) => e.cost < e.sell).length;
    if (!cheaper) throw new Error('This account sees no wholesale prices. Nothing was changed.');
    console.log(`${new Set(entries.map((e) => e.card)).size} products, ${entries.length} with every colour, model and size. ${cheaper} have a wholesale price below the selling price.`);

    const sources = [...new Set(entries.flatMap((e) => [e.image, e.cardImage]).filter((s) => s !== null))];
    let done = 0;
    const pictures = new Map(await each(sources, 8, async (s) => {
      const saved = await savePicture(s, folder);
      if (++done % 250 === 0 || done === sources.length) console.log(`Pictures: ${done} / ${sources.length}`);
      return [s, saved] as const;
    }));
    const missing = [...pictures.values()].filter((p) => !p).length;
    const count = await save(pool, entries, pictures);
    console.log(`DONE. New: ${count.added}, changed: ${count.changed}, no longer at A to Z: ${count.gone}, pictures missing: ${missing}${missing ? ' (run it again to try them once more)' : ''}`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
