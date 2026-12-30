import { getUser } from "@/lib/db";
import { receipt } from "@/lib/receipt";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getUser().catch(() => null);
  const b = user?.data.batches.find((x) => x.id === id);
  const key = new URL(req.url).searchParams.get("quote");
  const log = key
    ? b?.logs.find((l) => l.id === key && l.snapshot && l.delivery)
    : undefined;
  if (!user || !b || !(key ? log : b.deal))
    return new Response("Catatan tidak ditemukan", { status: 404 });
  const file = await receipt(user, b, log);
  return new Response(file.bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="' + file.ref + '.pdf"',
      "Cache-Control": "private, no-store",
      "X-PanenDeal-Archive": file.stored ? "private" : "generated",
    },
  });
}
