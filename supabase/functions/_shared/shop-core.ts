// Afterset pre-order backend core. Runtime-agnostic: used by the Cloudflare Worker
// (D1 storage) and by the local dev server (in-memory storage). Prices are always
// computed here, never trusted from the browser.

export const FORMULAS = {
  antibacterial: { name: "Antibacterial", note: "With salicylic acid" },
  gentle: { name: "Gentle", note: "Aloe vera and chamomile" },
} as const;
export type Formula = keyof typeof FORMULAS;
// scents per formula; the first is the default. Anti-sweat (peppermint) is coming soon and not orderable yet.
export const SCENTS: Record<Formula, Record<string, string>> = {
  antibacterial: { lemon: "Lemon" },
  gentle: { scentless: "Scentless", rose: "Rose water" },
};
export const PACKS: Record<number, number> = { 10: 500, 20: 900, 50: 2000 }; // pence
export const FREE_SHIP_FROM = 2000;
export const SHIPPING = {
  standard: { label: "Standard UK delivery", price: 350 },
  express: { label: "Express UK delivery", price: 595 },
} as const;
export type ShipMethod = keyof typeof SHIPPING;
export const SHIP_WINDOW_DEFAULT = "early 2027";

export type Line = { formula: Formula; scent: string; pack: number; qty: number };
export type Customer = {
  email: string; firstName: string; lastName: string; line1: string; line2: string;
  city: string; postcode: string; phone: string; marketing: boolean;
};
export type OrderStatus = "reserved" | "awaiting_payment" | "payment_pending" | "paid" | "cancelled";
export type Order = {
  id: string; token: string; createdAt: string; status: OrderStatus;
  payment: "card" | "reserve"; shipping: ShipMethod;
  items: Line[]; customer: Customer;
  subtotal: number; shippingCost: number; total: number; currency: "gbp";
  stripeSessionId: string | null;
};
export interface OrderStore {
  insert(o: Order): Promise<void>;
  get(id: string): Promise<Order | null>;
  update(id: string, patch: Partial<Pick<Order, "status" | "stripeSessionId">>): Promise<void>;
}
export class HttpError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

const str = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export function normalise(body: any): { items: Line[]; customer: Customer; shipping: ShipMethod; payment: "card" | "reserve" } {
  if (!body || typeof body !== "object") throw new HttpError(400, "Invalid request.");
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, 12) : [];
  const merged = new Map<string, Line>();
  for (const it of rawItems) {
    const formula = it?.formula as Formula;
    const pack = Number(it?.pack);
    const qty = Math.floor(Number(it?.qty));
    if (!(formula in FORMULAS) || !(pack in PACKS) || !(qty >= 1 && qty <= 10)) throw new HttpError(400, "Your bag has an item we don't recognise. Please rebuild it.");
    const scents = SCENTS[formula];
    const scent = it?.scent === undefined ? Object.keys(scents)[0] : String(it.scent);
    if (!(scent in scents)) throw new HttpError(400, "Your bag has a scent we don't recognise. Please rebuild it.");
    const key = formula + ":" + scent + ":" + pack;
    const ex = merged.get(key);
    if (ex) ex.qty = Math.min(10, ex.qty + qty); else merged.set(key, { formula, scent, pack, qty });
  }
  const items = [...merged.values()];
  if (!items.length) throw new HttpError(400, "Your bag is empty.");

  const c = body.customer || {};
  const customer: Customer = {
    email: str(c.email, 200).toLowerCase(), firstName: str(c.firstName, 60), lastName: str(c.lastName, 60),
    line1: str(c.line1, 120), line2: str(c.line2, 120), city: str(c.city, 60),
    postcode: str(c.postcode, 10).toUpperCase(), phone: str(c.phone, 30), marketing: !!c.marketing,
  };
  if (!EMAIL.test(customer.email)) throw new HttpError(400, "Enter a valid email address.");
  if (!customer.firstName || !customer.lastName) throw new HttpError(400, "Enter your name.");
  if (customer.line1.length < 3 || !customer.city) throw new HttpError(400, "Enter your delivery address.");
  if (!POSTCODE.test(customer.postcode)) throw new HttpError(400, "Enter a valid UK postcode.");

  const shipping: ShipMethod = body.shipping === "express" ? "express" : "standard";
  const payment = body.payment === "card" ? "card" : "reserve";
  return { items, customer, shipping, payment };
}

export function price(items: Line[], shipping: ShipMethod) {
  const subtotal = items.reduce((a, l) => a + PACKS[l.pack] * l.qty, 0);
  const shippingCost = shipping === "express" ? SHIPPING.express.price : subtotal >= FREE_SHIP_FROM ? 0 : SHIPPING.standard.price;
  return { subtotal, shippingCost, total: subtotal + shippingCost };
}

function rand(n: number, alphabet: string) {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return [...b].map((x) => alphabet[x % alphabet.length]).join("");
}
const newId = () => "AFT-" + rand(6, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
const newToken = () => rand(24, "abcdefghijklmnopqrstuvwxyz0123456789");

export type Env = { stripeKey?: string; shipWindow?: string; siteUrl?: string };

export function publicConfig(env: Env) {
  return { stripe: !!env.stripeKey, shipWindow: env.shipWindow || SHIP_WINDOW_DEFAULT, currency: "gbp" };
}

export function publicOrder(o: Order) {
  return {
    id: o.id, token: o.token, status: o.status, payment: o.payment, shipping: o.shipping,
    items: o.items, subtotal: o.subtotal, shippingCost: o.shippingCost, total: o.total,
    email: o.customer.email, firstName: o.customer.firstName, createdAt: o.createdAt,
  };
}

async function stripe(key: string, method: "GET" | "POST", path: string, params?: URLSearchParams) {
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method,
    headers: { authorization: "Bearer " + key, "content-type": "application/x-www-form-urlencoded" },
    body: params ? params.toString() : undefined,
  });
  const json: any = await res.json();
  if (!res.ok) throw new HttpError(502, "Payment provider error: " + (json?.error?.message || res.status));
  return json;
}

export async function createOrder(store: OrderStore, env: Env, origin: string, body: unknown) {
  const n = normalise(body);
  if (n.payment === "card" && !env.stripeKey) throw new HttpError(400, "Card payments aren't open yet. Choose reserve now, pay later.");
  const p = price(n.items, n.shipping);
  const order: Order = {
    id: newId(), token: newToken(), createdAt: new Date().toISOString(),
    status: n.payment === "card" ? "awaiting_payment" : "reserved",
    payment: n.payment, shipping: n.shipping, items: n.items, customer: n.customer,
    ...p, currency: "gbp", stripeSessionId: null,
  };
  await store.insert(order);

  let checkoutUrl: string | null = null;
  if (n.payment === "card" && env.stripeKey) {
    const q = new URLSearchParams();
    q.set("mode", "payment");
    q.set("customer_email", order.customer.email);
    q.set("client_reference_id", order.id);
    q.set("metadata[order_id]", order.id);
    q.set("success_url", `${origin}/?order=${order.id}&t=${order.token}`);
    q.set("cancel_url", `${origin}/?checkout=cancelled`);
    q.set("payment_intent_data[description]", `Afterset pre-order ${order.id}`);
    q.set("payment_intent_data[metadata][order_id]", order.id);
    order.items.forEach((l, i) => {
      q.set(`line_items[${i}][quantity]`, String(l.qty));
      q.set(`line_items[${i}][price_data][currency]`, "gbp");
      q.set(`line_items[${i}][price_data][unit_amount]`, String(PACKS[l.pack]));
      q.set(`line_items[${i}][price_data][product_data][name]`, `Afterset ${FORMULAS[l.formula].name} (${SCENTS[l.formula][l.scent]}) body wipes, ${l.pack} pack`);
      q.set(`line_items[${i}][price_data][product_data][description]`, `Pre-order. ${l.pack} individually wrapped XL wipes, 30 x 30 cm.`);
    });
    if (order.shippingCost > 0) {
      const i = order.items.length;
      q.set(`line_items[${i}][quantity]`, "1");
      q.set(`line_items[${i}][price_data][currency]`, "gbp");
      q.set(`line_items[${i}][price_data][unit_amount]`, String(order.shippingCost));
      q.set(`line_items[${i}][price_data][product_data][name]`, SHIPPING[order.shipping].label);
    }
    const session = await stripe(env.stripeKey, "POST", "checkout/sessions", q);
    await store.update(order.id, { stripeSessionId: session.id });
    checkoutUrl = session.url;
  }
  return { ...publicOrder(order), checkoutUrl };
}

export async function getOrder(store: OrderStore, env: Env, id: string, token: string) {
  const o = await store.get(id);
  if (!o || !token || o.token !== token) throw new HttpError(404, "Order not found.");
  if ((o.status === "awaiting_payment" || o.status === "payment_pending") && o.stripeSessionId && env.stripeKey) {
    const s = await stripe(env.stripeKey, "GET", "checkout/sessions/" + encodeURIComponent(o.stripeSessionId));
    const next: OrderStatus = s.payment_status === "paid" ? "paid" : s.status === "complete" ? "payment_pending" : o.status;
    if (next !== o.status) { await store.update(o.id, { status: next }); o.status = next; }
  }
  return publicOrder(o);
}

// Shared JSON request router: returns null when the path is not an API route.
export async function handleApi(req: Request, store: OrderStore | null, env: Env): Promise<Response | null> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/api/")) return null;
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  try {
    if (url.pathname === "/api/config" && req.method === "GET") return json(publicConfig(env));
    if (!store) throw new HttpError(503, "Orders are temporarily unavailable.");
    if (url.pathname === "/api/orders" && req.method === "POST") {
      const len = Number(req.headers.get("content-length") || 0);
      if (len > 20000) throw new HttpError(413, "Request too large.");
      const body = await req.json().catch(() => null);
      return json(await createOrder(store, env, (env.siteUrl || url.origin).replace(/\/$/, ""), body), 201);
    }
    const m = url.pathname.match(/^\/api\/orders\/(AFT-[A-Z0-9]{6})$/);
    if (m && req.method === "GET") return json(await getOrder(store, env, m[1], url.searchParams.get("t") || ""));
    throw new HttpError(404, "Not found.");
  } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
