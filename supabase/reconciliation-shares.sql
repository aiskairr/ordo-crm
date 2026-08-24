create table if not exists public.crm_reconciliation_shares (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  counterparty_id text not null,
  counterparty_name text not null default '',
  date_from date not null default date '2020-01-01',
  expires_at timestamptz not null,
  active boolean not null default true,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  last_accessed_at timestamptz
);

create index if not exists crm_reconciliation_shares_counterparty_idx
  on public.crm_reconciliation_shares (counterparty_id, created_at desc);

create index if not exists crm_reconciliation_shares_expires_at_idx
  on public.crm_reconciliation_shares (expires_at)
  where active = true;

alter table public.crm_reconciliation_shares enable row level security;

comment on table public.crm_reconciliation_shares is
  'Безопасные публичные ссылки на акты сверки. В базе хранится только SHA-256 хеш токена.';
