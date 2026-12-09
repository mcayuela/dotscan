import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { handleApi, type ScanConfig } from "./scanBraille.ts";

/** Converteix la petició de Node en una Request estàndard i hi escriu la Response. */
export async function serveApi(
  req: IncomingMessage,
  res: ServerResponse,
  config: ScanConfig,
): Promise<boolean> {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (!url.pathname.startsWith("/api/")) return false;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else if (v !== undefined) headers.set(k, v);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const request = new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
    // @ts-expect-error `duplex` és obligatori a Node per enviar un stream com a cos
    duplex: hasBody ? "half" : undefined,
  });

  try {
    const response = await handleApi(request, config);
    if (!response) return false;
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error("[api] error inesperat:", e);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Error intern del servidor." }));
  }
  return true;
}
