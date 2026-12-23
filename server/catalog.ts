import type { Pool } from 'pg';

/** One thing to buy. `choice` goes with the card's `options`, in the same order. */
export type CatalogItem = { id: string; price: number | null; image: string | null; available: boolean; choice: string[] };
export type CatalogCard = { id: string; name: string; category: string; subcategory: string; image: string | null; options: string[]; items: CatalogItem[] };

/** Open to everyone, so it names its columns: never the cost or the quantity in stock. */
export async function readCatalog(pool: Pool): Promise<CatalogCard[]> {
  const { rows } = await pool.query<{ card: string; name: string; category: string; subcategory: string; card_image: string | null; options: string[] } & CatalogItem>(
    `select c.card_id as card, c.card_name as name, c.category, c.subcategory, c.card_image, c.options, c.choice, c.available,
            p.id, nullif(p.sell_price, 0)::float8 as price, case when p.image_path like '/api/images/%' then p.image_path end as image
     from pos_catalog c join products p on p.id = c.product_id where c.listed order by c.position`);
  const cards = new Map<string, CatalogCard>();
  for (const { card, name, category, subcategory, card_image, options, id, price, image, available, choice } of rows) {
    let c = cards.get(card);
    if (!c) cards.set(card, (c = { id: card, name, category, subcategory, image: card_image ?? image, options, items: [] }));
    c.items.push({ id, price, image, available, choice });
  }
  return [...cards.values()];
}
