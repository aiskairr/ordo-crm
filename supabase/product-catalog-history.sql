create table if not exists public.crm_product_catalog_history (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text not null default '',
  show_prices boolean not null default true,
  price_type_name text not null default '',
  items_count integer not null default 0,
  payload jsonb not null default '{}'::jsonb,
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists crm_product_catalog_history_created_at_idx
  on public.crm_product_catalog_history (created_at desc);

alter table public.crm_product_catalog_history enable row level security;

revoke all on table public.crm_product_catalog_history from anon, authenticated;

