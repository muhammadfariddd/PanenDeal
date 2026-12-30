// Shared, fixed SQL. The HTTPS transport sends an operation name and bound values only.
export const statements = Object.freeze({
  health: "select 1 as status",
  readSession:
    "select u.id,u.data from pd_users u join pd_sessions s on u.id=s.owner where s.token=$1 and s.expires>$2",
  updateAccount:
    "update pd_users set data=$1,revision=$2 where id=$3 and revision=$4 returning id",
  discardDemo:
    "delete from pd_users where secret='demo' and id in (select owner from pd_sessions where token=$1)",
  endSession: "delete from pd_sessions where token=$1",
  createAccount:
    "insert into pd_users (id,email,secret,data,revision) values ($1,$2,$3,$4,0) on conflict do nothing returning id",
  expireDemos:
    "delete from pd_users where secret='demo' and id in (select owner from pd_sessions where expires<$1) and not exists(select 1 from pd_sessions where owner=pd_users.id and expires>=$2)",
  expireSessions: "delete from pd_sessions where expires<$1",
  startSession:
    "insert into pd_sessions(token,owner,expires) values ($1,$2,$3)",
  queueReceipt:
    "insert into pd_receipts(id,owner,proof,created) values($1,$2,$3,$4) on conflict(id) do update set proof=excluded.proof",
  receiveReceipt:
    "update pd_receipts set received=coalesce(received,$1) where id=$2 and proof=$3 returning owner,received",
  trimReceipts:
    "delete from pd_receipts where owner=$1 and id not in (select id from pd_receipts where owner=$2 order by created desc limit 50)",
  price: "select content from pd_prices where lookup=$1 and expires>$2",
  cachePrice:
    "insert into pd_prices (lookup,content,expires) values ($1,$2,$3) on conflict(lookup) do update set content=excluded.content,expires=excluded.expires",
  profile:
    "select u.id, u.revision, u.data::jsonb->>'name' as name, u.data::jsonb->>'city' as city, u.data::jsonb->>'demo' as demo,\n   case when u.data::jsonb->'ledger' is null then 1 else 0 end as legacy\n   from pd_users u join pd_sessions s on u.id=s.owner where s.token=$1 and s.expires>$2",
});
export const filters = Object.freeze({
  "": "",
  naik: " and gain>0",
  tetap: " and gain=0",
  turun: " and gain<0",
});
export function ledgerStatement(result, legacy = false, pg = true) {
  if (!Object.hasOwn(filters, result)) throw Error("Unknown ledger filter");
  const condition = filters[result];
  if (pg && !legacy)
    return `with filtered as (
     select item, net, gain, recorded, batch_id from public.pd_deals
     where owner=$1 and (crop=$2 or $3='') ${condition}
  ), totals as (select count(*) as n,coalesce(sum(net),0) as income,coalesce(sum(gain),0) as diff from filtered),
  subset as (select item, recorded, batch_id from filtered order by recorded desc,batch_id limit 10 offset $4)
  select totals.*,subset.item from totals left join subset on true order by subset.recorded desc,subset.batch_id`;
  const rows = pg
    ? "jsonb_array_elements(coalesce(u.data::jsonb->'ledger', $1::jsonb))"
    : "json_each(coalesce(json_extract(u.data, '$.ledger'),$1))";
  return `with entries as (
    select line.value as item,cast(line.value->>'net' as bigint) as net,cast(line.value->>'gain' as bigint) as gain
    from pd_users u, ${rows} as line where u.id=$2
 ), filtered as (select * from entries where (item->>'crop'=$3 or $4='') ${condition}),
 totals as (select count(*) as n,coalesce(sum(net),0) as income,coalesce(sum(gain),0) as diff from filtered),
 subset as (select item from filtered order by cast(item->>'at' as bigint) desc, item->>'id' limit 10 offset $5)
 select totals.*,subset.item from totals left join subset on true order by cast(subset.item->>'at' as bigint) desc,subset.item->>'id'`;
}
export const operations = Object.freeze({
  ...statements,
  ...Object.fromEntries(
    Object.keys(filters).flatMap((key) => [
      ["history_" + key, ledgerStatement(key)],
      ["legacy_" + key, ledgerStatement(key, true)],
    ]),
  ),
});
