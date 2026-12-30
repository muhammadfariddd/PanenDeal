import { notFound } from "next/navigation";
import { Auth } from "@/components/Auth";
import App from "@/components/App";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string; detail?: string[] }>;
}) {
  const { section, detail } = await params;
  if (section === "login" || section === "register")
    return <Auth register={section === "register"} />;
  if (!["panen", "dashboard", "riwayat", "pengaturan"].includes(section))
    notFound();
  return <App section={section} batchId={detail?.[0]} />;
}
