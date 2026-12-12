// Afterset shop API on Supabase Edge Functions.
//   GET  /functions/v1/shop/config
//   POST /functions/v1/shop/orders
//   GET  /functions/v1/shop/orders/AFT-XXXXXX?t=TOKEN
// Deploy with: supabase functions deploy shop --no-verify-jwt
// Secrets: STRIPE_SECRET_KEY (optional, enables card payment), SITE_URL (required
// for Stripe redirects), SHIP_WINDOW (optional), ALLOWED_ORIGIN (optional, CORS).
import { createClient } from "npm:@supabase/supabase-js@2";
import { handleApi, type Order, type OrderStore } from "../_shared/shop-core.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const store: OrderStore = {
  async insert(o: Order) {
    const { error } = await db.from("orders").insert({
      id: o.id, token: o.token, created_at: o.createdAt, status: o.status, payment: o.payment,
      shipping: o.shipping, email: o.customer.email, first_name: o.customer.firstName,
      last_name: o.customer.lastName, customer: o.customer, items: o.items, subtotal: o.subtotal,
      shipping_cost: o.shippingCost, total: o.total, currency: o.currency, stripe_session_id: o.stripeSessionId,
    });
    if (error) throw error;
  },
  async get(id: string) {
    const { data, error } = await db.from("orders").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      id: data.id, token: data.token, createdAt: data.created_at, status: data.status, payment: data.payment,
      shipping: data.shipping, customer: data.customer, items: data.items, subtotal: data.subtotal,
      shippingCost: data.shipping_cost, total: data.total, currency: data.currency, stripeSessionId: data.stripe_session_id,
    } as Order;
  },
  async update(id, patch) {
    const row: Record<string, unknown> = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.stripeSessionId !== undefined) row.stripe_session_id = patch.stripeSessionId;
    const { error } = await db.from("orders").update(row).eq("id", id);
    if (error) throw error;
  },
};

const allowed = Deno.env.get("ALLOWED_ORIGIN") || "*";
const cors = {
  "access-control-allow-origin": allowed,
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, apikey, x-client-info",
  "access-control-max-age": "86400",
  vary: "origin",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  // Map /shop/... (or /functions/v1/shop/...) onto the core's /api/... routes.
  const url = new URL(req.url);
  url.pathname = url.pathname.replace(/^(\/functions\/v1)?\/shop/, "/api");
  const inner = new Request(url, req);
  const res = (await handleApi(inner, store, {
    stripeKey: Deno.env.get("STRIPE_SECRET_KEY") || undefined,
    shipWindow: Deno.env.get("SHIP_WINDOW") || undefined,
    siteUrl: Deno.env.get("SITE_URL") || undefined,
  })) ?? new Response(JSON.stringify({ error: "Not found." }), { status: 404, headers: { "content-type": "application/json" } });
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(cors)) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
});
