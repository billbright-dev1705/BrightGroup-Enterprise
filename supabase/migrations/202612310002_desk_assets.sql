begin;
set local lock_timeout='5s';
create table public.desk_assets(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null default bgoc_private.org() references public.organizations(id) on delete cascade,
 tag text not null check(tag ~ '^[A-Z0-9][A-Z0-9._/-]{0,39}$'),
 name text not null check(length(btrim(name)) between 1 and 120),
 kind text not null check(kind in ('Computer','Phone','Network','Printer','Server','Software','Peripheral','Other')),
 state text not null check(state in ('In stock','In use','In repair','Retired')),
 serial text not null default '' check(length(serial)<=100),
 custodian text not null default '' check(length(custodian)<=120),
 location text not null default '' check(length(location)<=120),
 warranty date,
 revision integer not null default 1,
 modified timestamptz not null default now(),
 unique(organization_id,tag), unique(organization_id,id)
);
alter table public.desk_assets enable row level security;
revoke all on public.desk_assets from public,anon,authenticated,service_role;
grant select,insert(tag,name,kind,state,serial,custodian,location,warranty),
 update(tag,name,kind,state,serial,custodian,location,warranty) on public.desk_assets to authenticated;
alter table public.tickets add column asset_id uuid,
 add constraint asset_in_team foreign key(organization_id,asset_id) references public.desk_assets(organization_id,id);
create index desk_linked_tickets on public.tickets(organization_id,asset_id) where asset_id is not null;
grant update(asset_id) on public.tickets to authenticated;
create policy asset_read on public.desk_assets for select to authenticated using(
 organization_id=bgoc_private.org() and bgoc_private.desk_allowed() and
 (bgoc_private.admin() or exists(select 1 from public.tickets t
   join public.technicians a on t.technician_id=a.id and a.organization_id=t.organization_id
   where t.asset_id=desk_assets.id and t.organization_id=desk_assets.organization_id and a.user_id=auth.uid()))
);
create policy asset_create on public.desk_assets for insert to authenticated
 with check(organization_id=bgoc_private.org() and bgoc_private.admin() and bgoc_private.desk_allowed());
create policy asset_edit on public.desk_assets for update to authenticated
 using(organization_id=bgoc_private.org() and bgoc_private.admin() and bgoc_private.desk_allowed())
 with check(organization_id=bgoc_private.org() and bgoc_private.admin() and bgoc_private.desk_allowed());
create function bgoc_private.desk_asset_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='desk_assets' then
   new.revision=old.revision+1;
   new.modified=clock_timestamp();
 elsif not bgoc_private.admin() and (tg_op='INSERT' or new.technician is distinct from old.technician) then
   raise exception 'Admin required to assign work';
 elsif (tg_op='INSERT' and new.asset_id is not null) or (tg_op='UPDATE' and old.asset_id is distinct from new.asset_id) then
   if not bgoc_private.admin() or (new.asset_id is not null and not exists(
    select from public.desk_assets where id=new.asset_id and organization_id=new.organization_id and state<>'Retired'))
   then raise exception 'Asset unavailable';end if;
 end if;
 return new;
end$$;
revoke execute on function bgoc_private.desk_asset_guard() from public,anon,authenticated;
create trigger version_asset before update on public.desk_assets for each row execute function bgoc_private.desk_asset_guard();
create trigger validate_ticket_asset before insert or update of asset_id,technician on public.tickets for each row execute function bgoc_private.desk_asset_guard();
notify pgrst, 'reload schema';
commit;
