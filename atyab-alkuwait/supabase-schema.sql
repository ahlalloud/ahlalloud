-- أطياب الكويت: جداول مستقلة عن منتجات وطلبات أهل العود
create table if not exists public.atyab_kw_products (
  id uuid primary key default gen_random_uuid(), name_ar text not null,
  description_short text, description text, price_kwd numeric(10,3) check(price_kwd is null or price_kwd>=0),
  size text, category text, image_url text, original_image_url text, image_mode text not null default 'original',
  status text not null default 'draft' check(status in ('draft','published')),
  sort_order integer not null default 0, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.atyab_kw_products enable row level security;
create table if not exists public.atyab_kw_settings (
  id text primary key default 'main', whatsapp_number text not null default '',
  theme_json jsonb not null default '{"forest":"#523a27","forestDeep":"#2f2117","forestSoft":"#795b3d","paper":"#f6f0e6","paperDeep":"#e9dece","copper":"#b18b54","copperLight":"#d8bd8b","ink":"#372a1f","sage":"#e7dccb"}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.atyab_kw_settings enable row level security;
insert into public.atyab_kw_settings(id) values('main') on conflict(id) do nothing;
insert into storage.buckets(id,name,public) values('atyab-kw-product-images','atyab-kw-product-images',true) on conflict(id) do nothing;
-- RLS policies are created by the migration applied to the linked Supabase project.
