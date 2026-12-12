import type { Order, OrderStore } from "./shop-core";

type D1 = { prepare(q: string): { bind(...v: unknown[]): { run(): Promise<unknown>; first<T = any>(): Promise<T | null> } } };

export function d1Store(db: D1): OrderStore {
  return {
    async insert(o: Order) {
      await db.prepare(
        `INSERT INTO orders (id, token, created_at, status, payment, shipping, email, first_name, last_name, customer_json, items_json, subtotal, shipping_cost, total, currency, stripe_session_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).bind(o.id, o.token, o.createdAt, o.status, o.payment, o.shipping, o.customer.email, o.customer.firstName, o.customer.lastName,
        JSON.stringify(o.customer), JSON.stringify(o.items), o.subtotal, o.shippingCost, o.total, o.currency, o.stripeSessionId).run();
    },
    async get(id: string) {
      const r: any = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
      if (!r) return null;
      return {
        id: r.id, token: r.token, createdAt: r.created_at, status: r.status, payment: r.payment, shipping: r.shipping,
        customer: JSON.parse(r.customer_json), items: JSON.parse(r.items_json),
        subtotal: r.subtotal, shippingCost: r.shipping_cost, total: r.total, currency: r.currency, stripeSessionId: r.stripe_session_id,
      } as Order;
    },
    async update(id, patch) {
      if (patch.status !== undefined) await db.prepare("UPDATE orders SET status = ? WHERE id = ?").bind(patch.status, id).run();
      if (patch.stripeSessionId !== undefined) await db.prepare("UPDATE orders SET stripe_session_id = ? WHERE id = ?").bind(patch.stripeSessionId, id).run();
    },
  };
}
