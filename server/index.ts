/** Servidor de producció: serveix dist/ i /api/*. Ús: `npm run build && npm start`. */
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

const { serveApi } = await import("./nodeAdapter.ts");
const DIST = join(process.cwd(), "dist");
const PORT = Number(process.env.PORT ?? 8080);
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
};

createServer(async (req, res) => {
  if (await serveApi(req, res, { obrServiceUrl: process.env.OBR_SERVICE_URL })) return;
  const path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) file = join(DIST, "index.html");
  res.setHeader("Content-Type", MIME[extname(file)] ?? "application/octet-stream");
  res.end(readFileSync(file));
}).listen(PORT, "0.0.0.0", () => console.log(`DotScan a http://0.0.0.0:${PORT}`));
