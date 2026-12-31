import postgres from "postgres";
import { limitColumns } from "./statements.mjs";

// Also install this block on existing projects, without replaying the ledger setup.
export const limitSetup = `
create schema if not exists pd_internal;
revoke all on schema pd_internal from public;
create table if not exists pd_internal.pd_limits (${limitColumns});
create index if not exists pd_limit_expiry on pd_internal.pd_limits(expires) where day_tag='';
alter table pd_internal.pd_limits enable row level security;
revoke all on pd_internal.pd_limits from public;
do $roles$
declare principal text;
begin
  for principal in select rolname from pg_roles where rolname in ('anon','authenticated','service_role') loop
    execute format('revoke all on pd_internal.pd_limits from %I',principal);
  end loop;
end $roles$;`;

// The app server owns the tables. No Supabase browser role may query them.
// Keep the DDL in a single transaction, including the initial ledger projection.
export const pgSetup = `
create table if not exists public.pd_prices(lookup text primary key,content text not null,expires bigint not null);
create table if not exists public.pd_users(id text primary key,email text unique,secret text not null,data text not null,revision integer not null);
create table if not exists public.pd_sessions(token text primary key,owner text not null references public.pd_users(id) on delete cascade,expires bigint not null);
create table if not exists public.pd_receipts(id text primary key,owner text not null references public.pd_users(id) on delete cascade,proof text not null,received bigint,created bigint not null);
create index if not exists pd_session_owner on public.pd_sessions(owner);
create index if not exists pd_session_expiry on public.pd_sessions(expires);
create index if not exists pd_receipt_lookup on public.pd_receipts(owner,created desc);
create table if not exists public.pd_deals(
  owner text not null references public.pd_users(id) on delete cascade,
  batch_id text not null, offer_id text not null, recorded bigint not null,
  crop text not null, net bigint not null check(net > 0), gain bigint not null,
  item jsonb not null,
  primary key(owner,batch_id),
  check(item->>'id'=batch_id)
);
create index if not exists pd_history_recent on public.pd_deals(owner,recorded desc,batch_id);
create index if not exists pd_history_crop on public.pd_deals(owner,crop,recorded desc,batch_id);
alter table public.pd_prices enable row level security;
alter table public.pd_users enable row level security;
alter table public.pd_sessions enable row level security;
alter table public.pd_receipts enable row level security;
alter table public.pd_deals enable row level security;
revoke all on public.pd_prices,public.pd_users,public.pd_sessions,public.pd_receipts,public.pd_deals from public;
do $roles$
declare principal text;
begin
  for principal in select rolname from pg_roles where rolname in ('anon','authenticated','service_role') loop
    execute format('revoke all on public.pd_prices,public.pd_users,public.pd_sessions,public.pd_receipts,public.pd_deals from %I',principal);
  end loop;
end $roles$;
create schema if not exists pd_internal;
revoke all on schema pd_internal from public;
create or replace function pd_internal.sync_deals() returns trigger
language plpgsql security invoker set search_path = '' as $body$
declare doc jsonb := new.data::jsonb;
begin
  if tg_op='UPDATE' and old.secret<>'demo' then
    if exists(
      select 1 from jsonb_array_elements(old.data::jsonb->'batches') prior
      where prior->'deal'->>'offerId' is not null
      and not exists(select 1 from jsonb_array_elements(doc->'batches') current_batch where current_batch=prior)
    ) or exists(
      select 1 from public.pd_deals d where d.owner=old.id
      and not exists(select 1 from jsonb_array_elements(doc->'ledger') l where l=d.item)
    ) then raise exception 'Locked harvest cannot be revised' using errcode='23514';
    end if;
  end if;
  if new.secret='demo' then
    delete from public.pd_deals where owner=new.id;
  end if;
  if exists(select 1 from jsonb_array_elements(doc->'batches') b group by b->>'id' having count(*)>1)
     or (select count(*) from jsonb_array_elements(doc->'batches') b where b->'deal'->>'offerId' is not null) <> coalesce(jsonb_array_length(doc->'ledger'),0)
     or exists(select 1 from jsonb_array_elements(doc->'ledger') l group by l->>'id' having count(*)>1)
     or exists(
       select 1 from jsonb_array_elements(doc->'ledger') l where not exists (
        select 1 from jsonb_array_elements(doc->'batches') b, jsonb_array_elements(b->'offers') o
        where b->>'id'=l->>'id' and b->'deal'->>'offerId'=o->>'id' and b->'deal'->>'ref'=l->>'ref'
       )
     ) then raise exception 'Inconsistent harvest records' using errcode='23514';
  end if;
  insert into public.pd_deals(owner,batch_id,offer_id,recorded,crop,net,gain,item)
    select new.id,l->>'id',b->'deal'->>'offerId',(l->>'at')::bigint,l->>'crop',(l->>'net')::bigint,(l->>'gain')::bigint,l
    from jsonb_array_elements(doc->'ledger') l
    join jsonb_array_elements(doc->'batches') b on b->>'id'=l->>'id'
    on conflict(owner,batch_id) do nothing;
  return new;
end $body$;
revoke all on function pd_internal.sync_deals() from public;
create or replace trigger pd_project_deals after insert or update of data on public.pd_users
for each row execute function pd_internal.sync_deals();
insert into public.pd_deals(owner,batch_id,offer_id,recorded,crop,net,gain,item)
  select u.id,l->>'id',b->'deal'->>'offerId',(l->>'at')::bigint,l->>'crop',(l->>'net')::bigint,(l->>'gain')::bigint,l
  from public.pd_users u, jsonb_array_elements(u.data::jsonb->'ledger') l, jsonb_array_elements(u.data::jsonb->'batches') b
  where b->>'id'=l->>'id'
  on conflict(owner,batch_id) do nothing;
`;

export async function postgresStore(url: string) {
  const sql = postgres(url, {
    prepare: false,
    max: 2,
    idle_timeout: 30,
    connect_timeout: 10,
    onnotice: () => {},
  });
  try {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(6172194710)`;
      const [status] =
        await tx`select to_regclass('public.pd_deals') is not null and exists (select 1 from pg_trigger where tgrelid=to_regclass('public.pd_users') and tgname='pd_project_deals' and tgenabled<>'D') as ready`;
      if (!status.ready) await tx.unsafe(pgSetup).simple();
      const [limits] =
        await tx`select to_regclass('pd_internal.pd_limits') is not null as ready`;
      if (!limits.ready) await tx.unsafe(limitSetup).simple();
    });
    return sql;
  } catch (e) {
    await sql.end({ timeout: 1 });
    throw e;
  }
}
