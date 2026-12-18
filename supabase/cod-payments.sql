-- Учёт оплаты при доставке (остаток, который клиент отдаёт доставщику).
-- Записи хранятся целиком в jsonb, чтобы схему можно было расширять без миграций.
create table if not exists public.crm_cod_records (
  id text primary key,
  status text not null default 'awaiting_client'
    check (status in ('awaiting_client', 'with_courier', 'in_cash', 'cancelled')),
  delivery_id text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crm_cod_records_status_idx on public.crm_cod_records (status);
create index if not exists crm_cod_records_delivery_idx on public.crm_cod_records (delivery_id);
create index if not exists crm_cod_records_created_idx on public.crm_cod_records (created_at desc);

create table if not exists public.crm_cod_settings (
  key text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.crm_cod_records enable row level security;
alter table public.crm_cod_settings enable row level security;

revoke all on table public.crm_cod_records from anon, authenticated;
revoke all on table public.crm_cod_settings from anon, authenticated;
grant select, insert, update, delete on table public.crm_cod_records to service_role;
grant select, insert, update, delete on table public.crm_cod_settings to service_role;

comment on table public.crm_cod_records is
  'Cash-on-delivery balances: client owes -> courier holds -> in cash desk.';
