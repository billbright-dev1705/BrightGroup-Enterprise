-- Apply after the workspace foundation and prior BillingSys migrations.
begin;
create table billingsys.customer_profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role='customer'),
  notice_version text,
  accepted_at timestamptz,
  check ((notice_version is null) = (accepted_at is null))
);
alter table billingsys.customer_profiles enable row level security;
revoke all on billingsys.customer_profiles from public,anon,authenticated;
-- This profile never grants staff or platform permissions.
create function billingsys.new_customer_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into billingsys.customer_profiles(uid) values(new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function billingsys.new_customer_profile() from public,anon,authenticated;
create trigger billing_profile after insert on auth.users
for each row execute function billingsys.new_customer_profile();
insert into billingsys.customer_profiles(uid) select id from auth.users on conflict do nothing;

-- Only the server calls this after validating the session, CAPTCHA and notice.
create function public.billingsys_join(account_id uuid,address text,key_hash text,notice_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if notice_version is distinct from 'privacy-v1' or not exists(
    select 1 from auth.users u where u.id=account_id and lower(u.email)=lower(address)
      and u.email_confirmed_at is not null and u.deleted_at is null
  ) then return null; end if;
  result:=public.billingsys_enroll(account_id,address,key_hash);
  if result->>'kind'='merchant' then
    update billingsys.customer_profiles p set notice_version=$4,accepted_at=now()
      where p.uid=account_id and p.accepted_at is null;
  end if;
  return result;
end $$;
revoke all on function public.billingsys_join(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.billingsys_join(uuid,text,text,text) to service_role;
revoke execute on function public.billingsys_enroll(uuid,text,text) from service_role;

-- bgoc_private.org() checks active auth.sessions and requires aal2 for admins.
-- Own profile must remain readable before TOTP verification for MFA setup.
revoke insert,update,delete,truncate on public.employee_profiles,public.organizations from public,anon,authenticated;
alter table public.employee_profiles enable row level security;
alter table public.organizations enable row level security;
create policy profile_scope on public.employee_profiles as restrictive for select to authenticated
  using (id=(select auth.uid()) or (organization_id=(select bgoc_private.org()) and (select bgoc_private.admin()) and (select auth.jwt()->>'aal')='aal2'));
create policy organization_scope on public.organizations as restrictive for select to authenticated
  using (id=(select bgoc_private.org()));
do $$
declare tbl text;
begin
  foreach tbl in array array['retail_items','sales_receipts','tickets','technicians'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('create policy workspace_scope on public.%I as restrictive for all to authenticated
      using (organization_id=(select bgoc_private.org()))
      with check (organization_id=(select bgoc_private.org()))',tbl);
  end loop;
end $$;
commit;
