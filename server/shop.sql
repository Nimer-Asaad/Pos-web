-- The public shop. Run every time the server starts, so a server from before the shop gets these tables as well.
-- They are not in src/data/schema.ts: only the server and the importer use them, not the devices' copies.

-- What visitors see of a product. The name in the stock, the cost and the selling price stay in "products".
create table if not exists public.pos_catalog (
  product_id text primary key,
  -- One card in the shop: the product with all its colours, models and sizes.
  card_id text not null,
  card_name text not null,
  card_image text,
  category text not null,
  subcategory text not null,
  -- ["Colour", "Model"] for the card, ["Red", "A22"] for this product. Both empty when there is nothing to choose.
  options jsonb not null,
  choice jsonb not null,
  position int not null,
  -- The selling price and picture address at the supplier the last time, to notice when they change there.
  list_price bigint not null,
  image_source text,
  -- Whether the supplier has it now, and whether it is still on the supplier's site.
  available boolean not null,
  listed boolean not null default true
);

create table if not exists public.pos_orders (
  id bigint generated always as identity primary key,
  -- Made by the customer's page, so sending the same order twice saves it once.
  key uuid not null unique,
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  address text not null,
  note text,
  -- As they were when ordering: [{ id, name, qty, price }]
  items jsonb not null,
  total bigint not null,
  status text not null default 'new'
);
