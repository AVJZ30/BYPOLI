-- Ejecutar una vez en el SQL Editor del proyecto NUEVO de BY POLI.
-- Este archivo no contiene claves y no importa datos de M&J Shop.
begin;
create table public.bp_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.bp_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 48)
);
create unique index bp_categories_name_unique on public.bp_categories(lower(btrim(name)));

create function public.bp_valid_variants(items jsonb) returns boolean
language plpgsql immutable security invoker set search_path = ''
as $$
declare v jsonb; pair text; pairs text[] := '{}'; ids text[] := '{}';
begin
  if jsonb_typeof(items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(items) not between 1 and 60 then return false; end if;
  for v in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(v) is distinct from 'object' or coalesce(v->>'id','')='' or
      char_length(btrim(coalesce(v->>'size',''))) not between 1 and 25 or
      char_length(btrim(coalesce(v->>'color',''))) not between 1 and 40 or
      coalesce(v->>'hex','') !~ '^#[0-9a-fA-F]{6}$' or
      jsonb_typeof(v->'stock') is distinct from 'number' or
      coalesce(v->>'stock','') !~ '^[0-9]{1,6}$' then return false;
    end if;
    pair := lower(btrim(v->>'size')) || chr(31) || lower(btrim(v->>'color'));
    if pair=any(pairs) or (v->>'id')=any(ids) then return false; end if;
    pairs:=array_append(pairs,pair); ids:=array_append(ids,v->>'id');
  end loop;
  return true;
end $$;
revoke all on function public.bp_valid_variants(jsonb) from public;
grant execute on function public.bp_valid_variants(jsonb) to authenticated;

create table public.bp_products (
 id uuid primary key default gen_random_uuid(),
 category_id uuid not null references public.bp_categories(id) on delete restrict,
 name text not null check (char_length(btrim(name)) between 1 and 100),
 price numeric(10,2) not null check(price > 0 and price <= 100000),
 description text not null default '' check(char_length(description)<=600),
 image_url text not null default '' check(image_url='' or image_url~'^https://'),
 visible boolean not null default true,
 variants jsonb not null check(public.bp_valid_variants(variants)),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index bp_products_category on public.bp_products(category_id);
create table public.bp_sales (
 id uuid primary key default gen_random_uuid(),
 product_id uuid references public.bp_products(id) on delete set null,
 product_name text not null,
 size text not null,
 color text not null,
 quantity integer not null check(quantity between 1 and 999999),
 unit_price numeric(10,2) not null check(unit_price>0 and unit_price<=100000),
 created_at timestamptz not null default now()
);
create index bp_sales_created on public.bp_sales(created_at desc);
create function public.bp_touch_product() returns trigger
language plpgsql security invoker set search_path=''
as $$begin new.updated_at=now(); return new; end$$;
create trigger bp_touch_product before update on public.bp_products for each row execute function public.bp_touch_product();

alter table public.bp_admins enable row level security;
alter table public.bp_categories enable row level security;
alter table public.bp_products enable row level security;
alter table public.bp_sales enable row level security;
revoke all on public.bp_admins, public.bp_categories, public.bp_products, public.bp_sales from anon, authenticated;
grant select on public.bp_admins to authenticated;
grant select on public.bp_categories,public.bp_products to anon,authenticated;
grant insert,update,delete on public.bp_categories,public.bp_products to authenticated;
grant select,insert,delete on public.bp_sales to authenticated;

create policy bp_admin_own on public.bp_admins for select to authenticated using (user_id=(select auth.uid()));
create policy bp_categories_read on public.bp_categories for select to anon,authenticated using (true);
create policy bp_categories_write on public.bp_categories for all to authenticated
using (exists(select 1 from public.bp_admins where user_id=(select auth.uid())))
with check (exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_products_public on public.bp_products for select to anon,authenticated using(visible);
create policy bp_products_admin on public.bp_products for all to authenticated
using (exists(select 1 from public.bp_admins where user_id=(select auth.uid())))
with check (exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_sales_read on public.bp_sales for select to authenticated using(exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_sales_insert on public.bp_sales for insert to authenticated with check(exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_sales_delete on public.bp_sales for delete to authenticated using(exists(select 1 from public.bp_admins where user_id=(select auth.uid())));

-- SECURITY INVOKER: respeta RLS. Bloquea la prenda para evitar ventas simultáneas
-- que puedan dejar stock negativo. Registro y descuento quedan en la misma transacción.
create function public.bp_record_sale(p_product_id uuid,p_variant_id text,p_quantity integer,p_price numeric)
returns uuid language plpgsql security invoker set search_path=''
as $$
declare p public.bp_products%rowtype; v jsonb; idx integer; current_stock integer; result_id uuid;
begin
  if not exists(select 1 from public.bp_admins where user_id=(select auth.uid())) then raise exception 'Acceso denegado'; end if;
  if p_quantity is null or p_quantity not between 1 and 999999 or p_price is null or p_price<=0 or p_price>100000 then raise exception 'Cantidad o precio inválido'; end if;
  select * into p from public.bp_products where id=p_product_id for update;
  if not found then raise exception 'Prenda no encontrada'; end if;
  select value,(ordinality-1)::integer into v,idx from jsonb_array_elements(p.variants) with ordinality where value->>'id'=p_variant_id;
  if not found then raise exception 'Variante no encontrada'; end if;
  current_stock:=(v->>'stock')::integer;
  if current_stock<p_quantity then raise exception 'Stock insuficiente'; end if;
  update public.bp_products set variants=jsonb_set(p.variants,array[idx::text,'stock'],to_jsonb(current_stock-p_quantity)) where id=p_product_id;
  insert into public.bp_sales(product_id,product_name,size,color,quantity,unit_price) values(p.id,p.name,v->>'size',v->>'color',p_quantity,p_price) returning id into result_id;
  return result_id;
end $$;
revoke all on function public.bp_record_sale(uuid,text,integer,numeric) from public,anon,authenticated;
grant execute on function public.bp_record_sale(uuid,text,integer,numeric) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('bypoli-images','bypoli-images',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy bp_storage_admin_select on storage.objects for select to authenticated using(bucket_id='bypoli-images' and exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_storage_admin_upload on storage.objects for insert to authenticated with check(bucket_id='bypoli-images' and exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
create policy bp_storage_admin_delete on storage.objects for delete to authenticated using(bucket_id='bypoli-images' and exists(select 1 from public.bp_admins where user_id=(select auth.uid())));
insert into public.bp_categories(name) values('Blusas'),('Vestidos'),('Pantalones'),('Conjuntos'),('Accesorios');
commit;

-- Después de crear manualmente tu usuario administrador en Authentication > Users:
-- insert into public.bp_admins(user_id) select id from auth.users where email='CORREO_ADMIN';
