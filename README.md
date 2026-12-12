# Afterset pre-order site

- `public/` the site (HTML, CSS, JS, optimised film + photos, self-hosted Lenis).
- `server/shop-core.ts` pricing, validation, orders, Stripe Checkout (REST, no SDK).
- `server/d1-store.ts` + `migrations/` order storage on Cloudflare D1.
- `server/worker.ts` + `wrangler.jsonc` standalone Cloudflare deploy.
- `server/dev-server.ts` local test server (`node --experimental-strip-types server/dev-server.ts`; `MOCK_STRIPE=1` fakes Stripe).

Config: `STRIPE_SECRET_KEY` (secret; card payment is hidden until set), `SHIP_WINDOW` (default "early 2027").
Prices (pence): 10 pack 900, 20 pack 1600, 50 pack 3500. Standard delivery 350, free from 3000. Express 595.
