import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/nunito";
import "./global.css";
import "./workspace.css";
export const metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://127.0.0.1:3140"),
  openGraph: {
    title: "PanenDeal | Bandingkan tawaran panen",
    description:
      "Hitung penerimaan bersih dan tawar harga dengan bantuan Pande.",
    locale: "id_ID",
    images: ["/mascot/pande_teaching.webp"],
  },
  twitter: {
    card: "summary",
    title: "PanenDeal",
    images: ["/mascot/logo_panendeal.webp"],
  },
  title: "PanenDeal • Asisten Panen untuk Petani",
  description:
    "Bandingkan tawaran pengepul dan hitung penerimaan bersih panen bersama Pande.",
  icons: { icon: "/mascot/logo_panendeal.webp" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
