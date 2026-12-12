-- Afterset pre-orders. Written only by the `shop` Edge Function (service role).
create table if not exists public.orders (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now(),
  status text not null check (status in ('reserved','awaiting_payment','payment_pending','paid','cancelled')),
  payment text not null check (payment in ('card','reserve')),
  shipping text not null check (shipping in ('standard','express')),
  email text not null,
  first_name text not null,
  last_name text not null,
  customer jsonb not null,
  items jsonb not null,
  subtotal integer not null,
  shipping_cost integer not null,
  total integer not null,
  currency text not null default 'gbp',
  stripe_session_id text
);
create index if not exists orders_email_idx on public.orders (email);
create index if not exists orders_status_idx on public.orders (status);

-- Lock the table down: no public access at all. The Edge Function uses the
-- service role key, which bypasses RLS.
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
