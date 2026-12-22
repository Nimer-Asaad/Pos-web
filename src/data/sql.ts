import { columns, snake, tableNames } from './schema';

const types = { text: 'text', int: 'bigint', real: 'double precision', bool: 'boolean', time: 'timestamptz' };
const names = tableNames.map(snake);

const table = (t: (typeof tableNames)[number]) => {
  const cols = columns(t).map((c) => {
    const def = c.def === undefined ? '' : ` default ${typeof c.def === 'string' ? `'${c.def}'` : c.def}`;
    return `  ${snake(c.name)} ${types[c.type]}${c.nullable ? '' : ' not null'}${def}`;
  });
  return `create table public.${snake(t)} (\n${cols.join(',\n')},\n  rev bigint not null,\n  seq bigint not null,\n  primary key (id)\n);\ncreate index on public.${snake(t)} (rev);`;
};

/** The whole database, generated from schema.ts. Written to server/schema.sql. */
export const schemaSql = () => `-- Generated from src/data/schema.ts by \`npm run db:sql\`. Do not edit by hand.
-- The server runs it by itself on an empty database. Only the server connects to the database;
-- it checks who is signed in, then reads with pos_pull and writes with pos_push.

begin;

${tableNames.map(table).join('\n\n')}

-- One counter numbers every change, so a device can ask for "everything after N".
create table public.pos_meta (id int primary key check (id = 1), rev bigint not null);
insert into public.pos_meta values (1, 0);

create table public.pos_deleted (table_name text, id text, rev bigint not null, seq bigint not null, primary key (table_name, id));
create index on public.pos_deleted (rev);

-- Who may use the shop's data. Managed with server/users.ts.
create table public.pos_users (id uuid primary key, name text not null, password text not null, created_at timestamptz not null default now());
create unique index on public.pos_users (lower(name));
create table public.pos_sessions (token_hash text primary key, user_id uuid not null references public.pos_users (id) on delete cascade, expires_at timestamptz not null);

create function public.pos_tables() returns text[] language sql immutable set search_path = '' as $$
  select array[${names.map((n) => `'${n}'`).join(', ')}];
$$;

create function public.pos_pull(since bigint, page int) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  parts text;
  result jsonb;
begin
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
create function public.pos_push(ops jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  op jsonb;
  t text;
  start bigint;
  n bigint;
  cur_rev bigint;
  cur_seq bigint;
  seqs jsonb := '[]';
begin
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

commit;
`;
