import { query } from "@/lib/db";
export async function GET() {
  try {
    await query("select 1 as status");
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
