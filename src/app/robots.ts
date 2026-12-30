export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/panen", "/riwayat", "/pengaturan", "/api/"],
    },
    sitemap: new URL(
      "/sitemap.xml",
      process.env.APP_URL || "http://127.0.0.1:3140",
    ).href,
  };
}
