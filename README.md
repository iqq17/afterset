# Afterset pre-order site

Static front end (`public/`) + Supabase back end (`supabase/`). Visuals and the product film were made with Higgsfield.

## Structure
- `public/` the site: HTML, CSS, JS, optimised film and photos, self-hosted Lenis. Host it on any static host.
- `supabase/migrations/` the `orders` table (RLS on, no public access).
- `supabase/functions/shop/` Edge Function API: config, create order, read order. Uses the service role key server-side.
- `supabase/functions/_shared/shop-core.ts` pricing, validation, order logic and Stripe Checkout (REST, no SDK). Prices are always computed server-side.
- `server/dev-server.ts` local test server using the same core (`node --experimental-strip-types server/dev-server.ts`, `MOCK_STRIPE=1` fakes Stripe).

## Set up Supabase
```bash
supabase link --project-ref YOUR_REF
supabase db push
supabase secrets set SITE_URL=https://your-site.example STRIPE_SECRET_KEY=sk_live_... SHIP_WINDOW="early 2027"
supabase functions deploy shop --no-verify-jwt
```
Then set the API in `public/index.html`:
```html
<meta name="afterset-api" content="https://YOUR_REF.supabase.co/functions/v1/shop">
```
Without `STRIPE_SECRET_KEY` the card option is hidden and checkout runs as "reserve now, pay when it ships". Optional: `ALLOWED_ORIGIN` to restrict CORS to your site.

## Prices (pence)
10 pack 500 · 20 pack 1600 · 50 pack 3500 · standard delivery 350, free from 3000 · express 595.
