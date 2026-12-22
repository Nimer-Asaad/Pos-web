-- Generated from src/data/schema.ts by `npm run db:sql`. Do not edit by hand.
-- Run once in the SQL editor of a NEW, empty Supabase project.
--
-- Row level security is on for every table and no policy opens them, so the public key alone
-- reads and writes nothing. The app goes through pos_pull and pos_push, which serve only the
-- accounts listed in pos_staff.

begin;

create table public.products (
  id text not null,
  name text not null,
  barcode text,
  category text not null,
  supplier_id text,
  sell_price bigint not null,
  cost_price bigint not null,
  qty bigint not null,
  track_imei boolean not null,
  image_path text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.products (rev);
alter table public.products enable row level security;

create table public.customers (
  id text not null,
  name text not null,
  phone text,
  balance bigint not null default 0,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.customers (rev);
alter table public.customers enable row level security;

create table public.payments (
  id text not null,
  customer_id text not null,
  amount bigint not null,
  direction text not null,
  note text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.payments (rev);
alter table public.payments enable row level security;

create table public.sales (
  id text not null,
  customer_id text,
  total bigint not null,
  discount bigint not null,
  paid bigint not null,
  payment_type text not null,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.sales (rev);
alter table public.sales enable row level security;

create table public.sale_items (
  id text not null,
  sale_id text not null,
  product_id text not null,
  qty bigint not null,
  unit_price bigint not null,
  line_total bigint not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.sale_items (rev);
alter table public.sale_items enable row level security;

create table public.purchase_invoices (
  id text not null,
  invoice_number text not null,
  supplier text not null,
  total bigint not null,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_invoices (rev);
alter table public.purchase_invoices enable row level security;

create table public.purchase_invoice_items (
  id text not null,
  purchase_invoice_id text not null,
  product_id text not null,
  qty bigint not null,
  purchase_price bigint not null,
  sale_price bigint not null,
  line_total bigint not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_invoice_items (rev);
alter table public.purchase_invoice_items enable row level security;

create table public.suppliers (
  id text not null,
  name text not null,
  phone text,
  address text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.suppliers (rev);
alter table public.suppliers enable row level security;

create table public.purchases (
  id text not null,
  supplier_id text,
  invoice_number text,
  total bigint not null,
  paid bigint not null,
  discount bigint not null default 0,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchases (rev);
alter table public.purchases enable row level security;

create table public.purchase_items (
  id text not null,
  purchase_id text not null,
  product_id text not null,
  qty bigint not null,
  unit_cost bigint not null,
  line_total bigint not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_items (rev);
alter table public.purchase_items enable row level security;

create table public.purchase_payments (
  id text not null,
  purchase_id text,
  supplier_id text not null,
  amount bigint not null,
  discount bigint not null default 0,
  description text,
  payment_date timestamptz not null,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_payments (rev);
alter table public.purchase_payments enable row level security;

create table public.repairs (
  id text not null,
  customer_id text,
  customer_name text not null,
  customer_phone text,
  device text not null,
  model text,
  imei text,
  issue text not null,
  status text not null,
  estimated_cost bigint not null default 0,
  final_cost bigint not null default 0,
  discount bigint not null default 0,
  paid_at_receive bigint not null default 0,
  paid_at_delivery bigint not null default 0,
  total_paid bigint not null default 0,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  transaction_status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.repairs (rev);
alter table public.repairs enable row level security;

create table public.repair_parts (
  id text not null,
  repair_id text not null,
  product_id text not null,
  qty bigint not null,
  unit_price bigint not null,
  line_total bigint not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.repair_parts (rev);
alter table public.repair_parts enable row level security;

create table public.stock_movements (
  id text not null,
  product_id text not null,
  type text not null,
  qty_delta bigint not null,
  reason text not null,
  ref_id text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.stock_movements (rev);
alter table public.stock_movements enable row level security;

create table public.debts (
  id text not null,
  customer_id text,
  customer_name text not null,
  customer_phone text,
  source_type text not null,
  source_id text not null,
  amount bigint not null,
  due_date timestamptz,
  note text,
  created_at timestamptz not null,
  is_settled boolean not null default false,
  settled_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.debts (rev);
alter table public.debts enable row level security;

create table public.electricity_recharges (
  id text not null,
  customer_name text not null,
  subscription_number text,
  amount bigint not null,
  operated_at timestamptz not null,
  operation_type text not null default 'Electricity',
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.electricity_recharges (rev);
alter table public.electricity_recharges enable row level security;

create table public.wallet_operations (
  id text not null,
  customer_name text not null,
  amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.wallet_operations (rev);
alter table public.wallet_operations enable row level security;

create table public.telelink_operations (
  id text not null,
  customer_name text not null,
  amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.telelink_operations (rev);
alter table public.telelink_operations enable row level security;

create table public.farahnet_payments (
  id text not null,
  customer_name text not null,
  amount_paid bigint not null,
  profit_amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.farahnet_payments (rev);
alter table public.farahnet_payments enable row level security;

create table public.program_topups (
  id text not null,
  program_type text not null,
  amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.program_topups (rev);
alter table public.program_topups enable row level security;

create table public.settlements (
  id text not null,
  program_type text not null,
  amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.settlements (rev);
alter table public.settlements enable row level security;

create table public.repair_part_orders (
  id text not null,
  repair_id text not null,
  part_id text not null,
  supplier_id text,
  operated_at timestamptz not null,
  status text not null default 'Pending',
  quantity bigint not null,
  notes text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.repair_part_orders (rev);
alter table public.repair_part_orders enable row level security;

create table public.service_transactions (
  id text not null,
  category text not null,
  provider text not null,
  provider_label text,
  service_type text not null default 'bills',
  customer_name text,
  amount_cents bigint not null,
  provider_cost_cents bigint not null default 0,
  created_at timestamptz not null,
  notes text,
  sale_id text,
  profit_base_cents bigint not null default 0,
  bonus_profit_cents bigint not null default 0,
  profit_cents bigint,
  final_profit_cents bigint not null default 0,
  profit_percent double precision not null default 0,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.service_transactions (rev);
alter table public.service_transactions enable row level security;

create table public.cash_drawer_events (
  id text not null,
  event_type text not null,
  created_at timestamptz not null,
  notes text,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.cash_drawer_events (rev);
alter table public.cash_drawer_events enable row level security;

create table public.service_daily_inventory (
  id text not null,
  date timestamptz not null,
  provider text not null,
  opening_balance_cents bigint not null default 0,
  closing_balance_cents bigint not null default 0,
  notes text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.service_daily_inventory (rev);
alter table public.service_daily_inventory enable row level security;

create table public.side_revenue (
  id text not null,
  category text not null,
  description text not null,
  customer_name text,
  amount bigint not null,
  operated_at timestamptz not null,
  notes text,
  created_at timestamptz not null,
  status text not null default 'normal',
  reversed_at timestamptz,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.side_revenue (rev);
alter table public.side_revenue enable row level security;

create table public.supplier_requested_products (
  id text not null,
  supplier_id text not null,
  product_name text not null,
  requested_qty bigint not null default 1,
  customer_note text,
  status text not null default 'pending',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.supplier_requested_products (rev);
alter table public.supplier_requested_products enable row level security;

create table public.missing_products_notes (
  id text not null,
  item_name text not null,
  requested_qty bigint not null default 1,
  customer_note text,
  status text not null default 'open',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.missing_products_notes (rev);
alter table public.missing_products_notes enable row level security;

create table public.purchase_returns (
  id text not null,
  purchase_id text not null,
  supplier_id text not null,
  total bigint not null,
  note text,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_returns (rev);
alter table public.purchase_returns enable row level security;

create table public.purchase_return_items (
  id text not null,
  purchase_return_id text not null,
  purchase_id text not null,
  purchase_item_id text not null,
  product_id text not null,
  qty bigint not null,
  unit_cost bigint not null,
  line_total bigint not null,
  created_at timestamptz not null,
  rev bigint not null,
  seq bigint not null,
  primary key (id)
);
create index on public.purchase_return_items (rev);
alter table public.purchase_return_items enable row level security;

-- One counter numbers every change, so a device can ask for "everything after N".
create table public.pos_meta (id int primary key check (id = 1), rev bigint not null);
insert into public.pos_meta values (1, 0);

create table public.pos_deleted (table_name text, id text, rev bigint not null, seq bigint not null, primary key (table_name, id));
create index on public.pos_deleted (rev);

-- Who may use the shop's data. Add a row here for each account.
create table public.pos_staff (user_id uuid primary key references auth.users (id) on delete cascade);

alter table public.pos_meta enable row level security;
alter table public.pos_deleted enable row level security;
alter table public.pos_staff enable row level security;

create function public.pos_is_staff() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pos_staff where user_id = (select auth.uid()));
$$;

-- Realtime tells the devices that the counter moved.
create policy "staff see the counter" on public.pos_meta for select to authenticated using (public.pos_is_staff());
alter publication supabase_realtime add table public.pos_meta;

create function public.pos_tables() returns text[] language sql immutable set search_path = '' as $$
  select array['products', 'customers', 'payments', 'sales', 'sale_items', 'purchase_invoices', 'purchase_invoice_items', 'suppliers', 'purchases', 'purchase_items', 'purchase_payments', 'repairs', 'repair_parts', 'stock_movements', 'debts', 'electricity_recharges', 'wallet_operations', 'telelink_operations', 'farahnet_payments', 'program_topups', 'settlements', 'repair_part_orders', 'service_transactions', 'cash_drawer_events', 'service_daily_inventory', 'side_revenue', 'supplier_requested_products', 'missing_products_notes', 'purchase_returns', 'purchase_return_items'];
$$;

create function public.pos_pull(since bigint, page int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  parts text;
  result jsonb;
begin
  if not public.pos_is_staff() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select string_agg(format('(select %L::text as t, x.id, to_jsonb(x) as r, x.rev, x.seq from public.%I x where x.rev > $1 order by x.rev limit $2)', n, n), ' union all ')
    into parts from unnest(public.pos_tables()) n;
  execute 'select coalesce(jsonb_agg(jsonb_build_object(''t'', t, ''id'', id, ''row'', r, ''rev'', rev, ''seq'', seq) order by rev), ''[]'') from (select * from ('
    || parts || ' union all (select table_name, id, null::jsonb, rev, seq from public.pos_deleted where rev > $1 order by rev limit $2)) u order by rev limit $2) y'
    into result using since, page;
  return result;
end;
$$;

-- Saves all of ops or none. An op names the revision its row was read at (0 = new);
-- if the row has moved on since, everything is refused with P0409.
create function public.pos_push(ops jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  op jsonb;
  t text;
  start bigint;
  n bigint;
  cur_rev bigint;
  cur_seq bigint;
  seqs jsonb := '[]';
begin
  if not public.pos_is_staff() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- The lock makes savers take turns, so numbers appear in order.
  select rev into start from public.pos_meta where id = 1 for update;
  n := start;
  for op in select * from jsonb_array_elements(ops) loop
    t := op->>'t';
    if t is null or not t = any (public.pos_tables()) then
      raise exception 'unknown table %', t;
    end if;
    execute format('select rev, seq from public.%I where id = $1', t) into cur_rev, cur_seq using op->>'id';
    if coalesce(cur_rev, 0) <> (op->>'rev')::bigint then
      raise exception 'conflict' using errcode = 'P0409';
    end if;
    n := n + 1;
    cur_seq := coalesce(cur_seq, n);
    execute format('delete from public.%I where id = $1', t) using op->>'id';
    if jsonb_typeof(op->'row') = 'object' then
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', t, t)
        using (op->'row') || jsonb_build_object('id', op->>'id', 'rev', n, 'seq', cur_seq);
      delete from public.pos_deleted where table_name = t and id = op->>'id';
    else
      insert into public.pos_deleted values (t, op->>'id', n, cur_seq);
    end if;
    seqs := seqs || to_jsonb(cur_seq);
  end loop;
  update public.pos_meta set rev = n where id = 1;
  return jsonb_build_object('rev', start, 'seqs', seqs);
end;
$$;

revoke execute on function public.pos_is_staff(), public.pos_tables(), public.pos_pull(bigint, int), public.pos_push(jsonb) from public, anon;
grant execute on function public.pos_is_staff(), public.pos_pull(bigint, int), public.pos_push(jsonb) to authenticated;

commit;
