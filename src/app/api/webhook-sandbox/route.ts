import { receive } from "@/lib/delivery";
export async function POST(req: Request) {
  return receive(req);
}
