// Standalone Cloudflare Worker entry (static assets + API). The Higgsfield build
// mounts the same handleApi() inside its TanStack server instead.
import { handleApi } from "./shop-core";
import { d1Store } from "./d1-store";

export default {
  async fetch(req: Request, env: any): Promise<Response> {
    const api = await handleApi(req, env.DB ? d1Store(env.DB) : null, { stripeKey: env.STRIPE_SECRET_KEY, shipWindow: env.SHIP_WINDOW });
    if (api) return api;
    return env.ASSETS.fetch(req);
  },
};
