export const SUPABASE_SETUP_SQL = `-- 1) إنشاء جدول أصناف القائمة
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10, 2) not null default 0 check (price >= 0),
  category text not null default 'mains',
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2) سياسات الوصول بدون تسجيل دخول
-- تنبيه: هذا يسمح لأي شخص يملك رابط التطبيق بالتعديل على القائمة
alter table public.menu_items enable row level security;

create policy "Allow public read menu items"
  on public.menu_items for select
  using (true);

create policy "Allow direct insert menu items"
  on public.menu_items for insert
  with check (true);

create policy "Allow direct update menu items"
  on public.menu_items for update
  using (true)
  with check (true);

create policy "Allow direct delete menu items"
  on public.menu_items for delete
  using (true);

-- 3) إنشاء مساحة تخزين الصور العامة (menu_images)
insert into storage.buckets (id, name, public)
values ('menu_images', 'menu_images', true)
on conflict (id) do update set public = true;

-- 4) سياسات الوصول لصور القائمة بدون تسجيل دخول
create policy "Allow public view menu images"
  on storage.objects for select
  using (bucket_id = 'menu_images');

create policy "Allow direct upload menu images"
  on storage.objects for insert
  with check (bucket_id = 'menu_images');

create policy "Allow direct update menu images"
  on storage.objects for update
  using (bucket_id = 'menu_images')
  with check (bucket_id = 'menu_images');

create policy "Allow direct delete menu images"
  on storage.objects for delete
  using (bucket_id = 'menu_images');`;
