export default function sitemap() {
  return ["/", "/login", "/register"].map((path) => ({
    url: new URL(path, process.env.APP_URL || "http://127.0.0.1:3140").href,
  }));
}
