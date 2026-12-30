import { statements, ledgerStatement } from "./statements.mjs";
import { z } from "zod";
import { crops, ledger, type Entry, type Workspace } from "./domain";
import { query, Problem, getUser, sessionDigest } from "./db";

export const criteria = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  crop: z.union([z.enum(crops), z.literal("")]).default(""),
  result: z.enum(["", "naik", "tetap", "turun"]).default(""),
});
export type LedgerPage = z.infer<typeof criteria> & {
  entries: Entry[];
  total: number;
  net: number;
  gain: number;
};
// Read only summaries in the ledger. The full negotiation history stays on the server.
export async function history(params: URLSearchParams) {
  const filters = criteria.parse(Object.fromEntries(params));
  const { page, crop, result } = filters;
  const pg = !!(process.env.DATABASE_URL || process.env.PANENDEAL_EDGE_KEY);
  const token = await sessionDigest();
  const doc = "u.data";
  const [profile] = await query(
    pg
      ? statements.profile
      : `select u.id, u.revision, ${doc}->>'name' as name, ${doc}->>'city' as city, ${doc}->>'demo' as demo,
   case when ${doc}->'ledger' is null then 1 else 0 end as legacy
   from pd_users u join pd_sessions s on u.id=s.owner where s.token=$1 and s.expires>$2`,
    token,
    Date.now(),
  );
  if (!profile) throw new Problem("Sesi berakhir. Silakan masuk kembali.", 401);
  const id = String(profile.id);
  // Existing MVP accounts get a transient projection until their next write.
  const legacy =
    Number(profile.legacy) === 1
      ? JSON.stringify(ledger((await getUser()).data))
      : "[]";
  const fromLedger = pg && !Number(profile.legacy);
  const items = await query(
    ledgerStatement(result, !fromLedger, pg),
    ...(fromLedger ? [] : [legacy]),
    id,
    crop,
    crop,
    (page - 1) * 10,
  );
  const summary = items[0];
  const view: LedgerPage = {
    ...filters,
    entries: items.flatMap((r) =>
      r.item ? [typeof r.item === "string" ? JSON.parse(r.item) : r.item] : [],
    ),
    total: Number(summary.n),
    net: Number(summary.income),
    gain: Number(summary.diff),
  };
  const data: Workspace = {
    name: String(profile.name),
    city: String(profile.city),
    demo: ["true", "1"].includes(String(profile.demo)),
    revision: Number(profile.revision),
    batches: [],
  };
  return { view, data };
}
