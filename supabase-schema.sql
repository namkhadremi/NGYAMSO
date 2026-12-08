-- Run this entire file in Supabase > SQL Editor.
-- Creates customer profiles, service bookings, payment evidence and private file storage.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text unique not null default ('NGY-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_name text,
  phone text,
  service text not null,
  description text not null,
  preferred_date date,
  preferred_time text,
  urgency text default 'Normal',
  address text not null,
  directions text,
  latitude double precision,
  longitude double precision,
  photo_paths text[] not null default '{}',
  status text not null default 'Submitted',
  admin_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  rrno text not null,
  transaction_date date not null,
  evidence_path text not null,
  status text not null default 'Pending Verification',
  admin_notes text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;

drop policy if exists "Users can read own profile and admins all" on public.profiles;
create policy "Users can read own profile and admins all" on public.profiles
for select to authenticated using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "Users can update own basic profile" on public.profiles;
create policy "Users can update own basic profile" on public.profiles
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()) and role = 'customer');

drop policy if exists "Users read own bookings and admins all" on public.bookings;
create policy "Users read own bookings and admins all" on public.bookings
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Customers create own bookings" on public.bookings;
create policy "Customers create own bookings" on public.bookings
for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Admins update bookings" on public.bookings;
create policy "Admins update bookings" on public.bookings
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Users read own payments and admins all" on public.payments;
create policy "Users read own payments and admins all" on public.payments
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Customers submit own payment evidence" on public.payments;
create policy "Customers submit own payment evidence" on public.payments
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid()))
);

drop policy if exists "Admins update payment verification" on public.payments;
create policy "Admins update payment verification" on public.payments
for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Private storage bucket. Customer uploads are placed inside folders named by their auth user ID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ngyamso-uploads','ngyamso-uploads',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Customers upload into own folder" on storage.objects;
create policy "Customers upload into own folder" on storage.objects
for insert to authenticated with check (
  bucket_id = 'ngyamso-uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Customers and admins read permitted uploads" on storage.objects;
create policy "Customers and admins read permitted uploads" on storage.objects
for select to authenticated using (
  bucket_id = 'ngyamso-uploads'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_admin()
  )
);

-- IMPORTANT: after creating your own account, promote it to administrator manually.
-- Replace YOUR-USER-UUID with your auth.users ID, found in Supabase Authentication > Users.
-- update public.profiles set role = 'admin' where id = 'YOUR-USER-UUID';
