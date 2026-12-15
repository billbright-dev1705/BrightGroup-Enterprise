-- Run in Supabase SQL editor as project owner. No public signups.
create table if not exists public.employee_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9][a-z0-9_.-]{2,39}$'),
 full_name text not null,
 role text not null default 'employee' check(role in ('admin','employee','technician','accounts','hr')),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.employee_profiles enable row level security;
revoke all on public.employee_profiles from anon, authenticated;
grant select on public.employee_profiles to authenticated;
create or replace function public.is_enterprise_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.employee_profiles where id=auth.uid() and role='admin' and active);
$$;
revoke all on function public.is_enterprise_admin() from public;
grant execute on function public.is_enterprise_admin() to authenticated;
drop policy if exists employee_read on public.employee_profiles;
create policy employee_read on public.employee_profiles for select to authenticated using (id=auth.uid() or public.is_enterprise_admin());
-- Bootstrap AFTER creating contact.brightgroup@gmail.com in Authentication > Users.
insert into public.employee_profiles(id,username,full_name,role)
select id,'admin','Bright Group Administrator','admin' from auth.users where lower(email)='contact.brightgroup@gmail.com'
on conflict(id) do nothing;
