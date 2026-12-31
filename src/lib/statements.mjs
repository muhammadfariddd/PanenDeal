// Shared, fixed SQL. The HTTPS transport sends an operation name and bound values only.
// Fixed identifiers only. SQLite uses the same conflict and expiry rules as Postgres.
export const dailyModelLimit = 100;
export const limitColumns = `scope text primary key, hits integer not null check(hits>=0),
  expires bigint not null, daily_hits integer not null check(daily_hits>=0),
  day_tag text not null, seen bigint not null`;
export function limitStatements(pg = true) {
  const table = pg ? "pd_internal.pd_limits" : "pd_limits";
  return {
    // One atomic reservation for both windows. A denied request increments neither.
    reserveLimit: `insert into ${table} as bucket(scope,hits,expires,daily_hits,day_tag,seen)
      values ($1,1,$2,1,$3,$4)
      on conflict(scope) do update set
        hits=case when bucket.expires<=excluded.seen then 1 else bucket.hits+1 end,
        expires=case when bucket.expires<=excluded.seen then excluded.expires else bucket.expires end,
        daily_hits=case when excluded.day_tag='' or bucket.day_tag<excluded.day_tag then 1 else bucket.daily_hits+1 end,
        day_tag=excluded.day_tag, seen=excluded.seen
      where (bucket.expires<=excluded.seen or bucket.hits<$5)
        and (excluded.day_tag='' or bucket.day_tag<excluded.day_tag or
          (bucket.day_tag=excluded.day_tag and bucket.daily_hits<${dailyModelLimit}))
      returning expires`,
    limitHealth: `select scope from ${table} where 1=0`,
    releaseLogin: `update ${table} set hits=hits-1 where scope=$1 and expires=$2 and hits>0`,
    purgeLimits: `delete from ${table} where day_tag='' and expires<=$1`,
  };
}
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
  ...limitStatements(),
  ...Object.fromEntries(
    Object.keys(filters).flatMap((key) => [
      ["history_" + key, ledgerStatement(key)],
      ["legacy_" + key, ledgerStatement(key, true)],
    ]),
  ),
});
