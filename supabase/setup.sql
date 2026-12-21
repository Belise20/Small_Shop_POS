do $$
declare
  missing_tables text;
begin
  select string_agg(required.table_name, ', ')
  into missing_tables
  from (values
    ('shop_users'),
    ('products'),
    ('sales'),
    ('sale_items')
  ) as required(table_name)
  where to_regclass(format('public.%I', required.table_name)) is null;

  if missing_tables is not null then
    raise exception
      'Required application tables are missing: %. Run Django migrations against this Supabase project with `python manage.py migrate`, then rerun supabase/setup.sql.',
      missing_tables;
  end if;
end;
$$;

create or replace function public.assign_default_shop_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'role', '') not in ('cashier', 'owner') then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('role', 'cashier', 'approved', false);
  elsif coalesce(new.raw_app_meta_data ->> 'approved', 'false') <> 'true' then
    new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('approved', false);
  end if;
  return new;
end;
$$;

create or replace function public.sync_shop_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
  is_approved boolean;
begin
  assigned_role := coalesce(new.raw_app_meta_data ->> 'role', 'cashier');
  if assigned_role not in ('cashier', 'owner') then
    assigned_role := 'cashier';
  end if;
  is_approved := coalesce(new.raw_app_meta_data ->> 'approved', 'false') = 'true';
  insert into public.shop_users (id, email, role, is_approved)
  values (new.id, coalesce(new.email, ''), assigned_role, is_approved)
  on conflict (id) do update
  set email = excluded.email, role = excluded.role, is_approved = excluded.is_approved;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_assign_shop_role on auth.users;
create trigger on_auth_user_created_assign_shop_role
before insert or update of raw_app_meta_data on auth.users
for each row execute function public.assign_default_shop_role();

drop trigger if exists on_auth_user_created_sync_shop_profile on auth.users;
create trigger on_auth_user_created_sync_shop_profile
after insert or update of email, raw_app_meta_data on auth.users
for each row execute function public.sync_shop_user_profile();

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
where coalesce(raw_app_meta_data ->> 'role', '') not in ('cashier', 'owner')
   or raw_app_meta_data ->> 'approved' is null
   or not exists (
     select 1
     from public.shop_users existing
     where existing.id = auth.users.id
   );

alter table public.shop_users enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

revoke all on public.shop_users, public.products, public.sales, public.sale_items from anon, authenticated;

insert into public.products (name, price, stock)
select sample.name, sample.price, sample.stock
from (values
  ('Arabica Coffee Beans', 12.50, 24),
  ('Whole Milk', 2.80, 18),
  ('Brown Sugar', 3.25, 30),
  ('Green Tea', 6.40, 14),
  ('Dark Chocolate', 4.75, 12),
  ('Almond Biscuits', 5.20, 20),
  ('Honey Jar', 8.90, 8),
  ('Oat Milk', 3.60, 16),
  ('Paper Cups', 7.50, 4),
  ('Vanilla Syrup', 6.25, 3)
) as sample(name, price, stock)
where not exists (
  select 1 from public.products existing where existing.name = sample.name
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'shop_users_auth_user_fk'
  ) then
    alter table public.shop_users
      add constraint shop_users_auth_user_fk
      foreign key (id) references auth.users(id) on delete cascade;
  end if;
end;
$$;
