import { limits } from "@/lib/limits";
export async function GET() {
  try {
    await limits.health();
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
