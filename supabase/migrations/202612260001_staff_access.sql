begin;
-- End access for organization-managed usernames. Historical ticket and receipt references stay valid.
create or replace function public.revoke_workspace_staff(target uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  caller uuid:=auth.uid();
  org uuid:=bgoc_private.org();
begin
  if caller is null or org is null or target is null or target=caller
    or (auth.jwt()->>'aal') is distinct from 'aal2' or bgoc_private.admin() is not true then return false; end if;
  perform from public.employee_profiles where id=caller and organization_id=org and active and role='admin' for share;
  if not found then return false; end if;
  update public.employee_profiles set active=false
    where id=target and organization_id=org and active and role in ('employee','technician','accounts');
  return found;
end $$;
revoke all on function public.revoke_workspace_staff(uuid) from public,anon,authenticated;
grant execute on function public.revoke_workspace_staff(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
