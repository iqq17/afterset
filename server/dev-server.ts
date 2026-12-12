// Local test server: static files + the same API core, in-memory store.
// MOCK_STRIPE=1 stubs api.stripe.com so the card path can be tested end to end.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { handleApi, type Order, type OrderStore } from "../supabase/functions/_shared/shop-core.ts";

const PUB = join(import.meta.dirname, "..", "public");
const db = new Map<string, Order>();
const store: OrderStore = {
  async insert(o) { db.set(o.id, structuredClone(o)); },
  async get(id) { const o = db.get(id); return o ? structuredClone(o) : null; },
  async update(id, p) { const o = db.get(id); if (o) Object.assign(o, p); },
};
const mock = process.env.MOCK_STRIPE === "1";
const sessions = new Map<string, any>();
if (mock) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const u = String(input);
    if (!u.startsWith("https://api.stripe.com/")) return real(input, init);
    if (init?.method === "POST") {
      const p = new URLSearchParams(init.body);
      const id = "cs_test_" + Math.random().toString(36).slice(2);
      const s = { id, url: `http://localhost:${PORT}/__mock_stripe/${id}`, status: "open", payment_status: "unpaid", success_url: p.get("success_url"), params: Object.fromEntries(p) };
      sessions.set(id, s);
      return new Response(JSON.stringify(s), { status: 200 });
    }
    const id = u.split("/").pop()!;
    return new Response(JSON.stringify(sessions.get(id)), { status: 200 });
  }) as typeof fetch;
}
const PORT = Number(process.env.PORT || 8787);
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".mp4": "video/mp4", ".json": "application/json" };

http.createServer(async (req, res) => {
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  if (url.pathname.startsWith("/__mock_stripe/")) {
    const s = sessions.get(url.pathname.split("/").pop()!);
    s.status = "complete"; s.payment_status = "paid";
    res.writeHead(302, { location: s.success_url }); return res.end();
  }
  if (url.pathname === "/__orders") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify([...db.values()], null, 2)); }
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const request = new Request(url, { method: req.method, headers: req.headers as any, body: chunks.length ? Buffer.concat(chunks) : undefined });
  const api = await handleApi(request, store, { stripeKey: mock ? "sk_test_mock" : undefined });
  if (api) { res.writeHead(api.status, Object.fromEntries(api.headers)); return res.end(await api.text()); }
  const path = normalize(join(PUB, url.pathname === "/" ? "index.html" : url.pathname));
  if (!path.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(path); res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end("not found"); }
}).listen(PORT, () => console.log("dev on " + PORT + (mock ? " (mock stripe)" : "")));
