-- أطياب الكويت: قاعدة مستقلة عن بيانات أهل العود.
-- شغّل هذا الملف في مشروع Supabase المرتبط بالموقع بعد التأكد من وجود public.store_admins.

create extension if not exists pgcrypto;

create table if not exists public.atyab_kw_products (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  description_short text,
  description text,
  price_kwd numeric(10,3) check (price_kwd is null or price_kwd >= 0),
  size text,
  category text,
  image_url text,
  original_image_url text,
  image_mode text not null default 'original',
  status text not null default 'draft' check (status in ('draft','published')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.atyab_kw_settings (
  id text primary key default 'main',
  whatsapp_number text not null default '',
  theme_json jsonb not null default '{"forest":"#523a27","forestDeep":"#2f2117","forestSoft":"#795b3d","paper":"#f6f0e6","paperDeep":"#e9dece","copper":"#b18b54","copperLight":"#d8bd8b","ink":"#372a1f","sage":"#e7dccb"}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.atyab_kw_products enable row level security;
alter table public.atyab_kw_settings enable row level security;

drop policy if exists "atyab public read products" on public.atyab_kw_products;
drop policy if exists "atyab admins manage products" on public.atyab_kw_products;
drop policy if exists "atyab admins insert products" on public.atyab_kw_products;
drop policy if exists "atyab admins update products" on public.atyab_kw_products;
drop policy if exists "atyab admins delete products" on public.atyab_kw_products;
create policy "atyab public read products" on public.atyab_kw_products
for select to anon, authenticated
using (
  status = 'published'
  or exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()))
);
create policy "atyab admins insert products" on public.atyab_kw_products
for insert to authenticated
with check (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));
create policy "atyab admins update products" on public.atyab_kw_products
for update to authenticated
using (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));
create policy "atyab admins delete products" on public.atyab_kw_products
for delete to authenticated
using (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));

drop policy if exists "atyab public read settings" on public.atyab_kw_settings;
drop policy if exists "atyab admins manage settings" on public.atyab_kw_settings;
drop policy if exists "atyab admins insert settings" on public.atyab_kw_settings;
drop policy if exists "atyab admins update settings" on public.atyab_kw_settings;
create policy "atyab public read settings" on public.atyab_kw_settings
for select to anon, authenticated using (true);
create policy "atyab admins insert settings" on public.atyab_kw_settings
for insert to authenticated
with check (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));
create policy "atyab admins update settings" on public.atyab_kw_settings
for update to authenticated
using (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())))
with check (exists (select 1 from public.store_admins a where a.user_id = (select auth.uid())));

insert into public.atyab_kw_settings (id) values ('main')
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('atyab-kw-product-images', 'atyab-kw-product-images', true)
on conflict (id) do nothing;

drop policy if exists "atyab public view product images" on storage.objects;
drop policy if exists "atyab admins upload product images" on storage.objects;
drop policy if exists "atyab admins update product images" on storage.objects;
drop policy if exists "atyab admins delete product images" on storage.objects;
create policy "atyab public view product images" on storage.objects
for select to anon, authenticated using (bucket_id = 'atyab-kw-product-images');
create policy "atyab admins upload product images" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'atyab-kw-product-images'
  and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()))
);
create policy "atyab admins update product images" on storage.objects
for update to authenticated
using (
  bucket_id = 'atyab-kw-product-images'
  and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()))
)
with check (
  bucket_id = 'atyab-kw-product-images'
  and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()))
);
create policy "atyab admins delete product images" on storage.objects
for delete to authenticated
using (
  bucket_id = 'atyab-kw-product-images'
  and exists (select 1 from public.store_admins a where a.user_id = (select auth.uid()))
);

grant usage on schema public to anon, authenticated;
grant select on public.atyab_kw_products to anon, authenticated;
grant insert, update, delete on public.atyab_kw_products to authenticated;
grant select on public.atyab_kw_settings to anon, authenticated;
grant insert, update, delete on public.atyab_kw_settings to authenticated;
