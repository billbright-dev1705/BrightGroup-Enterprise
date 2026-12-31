begin;
set local lock_timeout='5s';
create function bgoc_private.desk_brand_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select bgoc_private.desk_allowed() and exists(
   select 1 from public.organizations where id=bgoc_private.org() and active and
   (desk_plan='enterprise' or (desk_plan='subscription' and desk_paid_until>now()))
 );
$$;
revoke all on function bgoc_private.desk_brand_allowed() from public,anon;
grant execute on function bgoc_private.desk_brand_allowed() to authenticated;
create table public.desk_brand(
 organization_id uuid primary key default bgoc_private.org() references public.organizations(id) on delete cascade,
 company text not null check(length(btrim(company)) between 2 and 70 and company !~ '[[:cntrl:]]'),
 logo text not null default '' check(length(logo)<=23000 and
  (logo='' or (logo ~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$' and right(encode(decode(substr(logo,24),'base64'),'hex'),4)='ffd9')))
);
alter table public.desk_brand enable row level security;
revoke all on public.desk_brand from public,anon,authenticated,service_role;
grant select,insert(company,logo),update(company,logo) on public.desk_brand to authenticated;
create policy brand_view on public.desk_brand for select to authenticated using
 (organization_id=bgoc_private.org() and bgoc_private.desk_brand_allowed());
create policy brand_insert on public.desk_brand for insert to authenticated with check
 (organization_id=bgoc_private.org() and bgoc_private.desk_brand_allowed() and bgoc_private.admin());
create policy brand_edit on public.desk_brand for update to authenticated using
 (organization_id=bgoc_private.org() and bgoc_private.desk_brand_allowed() and bgoc_private.admin())
 with check(organization_id=bgoc_private.org() and bgoc_private.desk_brand_allowed() and bgoc_private.admin());
notify pgrst,'reload schema';
commit;
