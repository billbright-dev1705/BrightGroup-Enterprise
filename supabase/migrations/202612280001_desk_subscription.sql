begin;
set local lock_timeout = '4s';
-- The organization is the billing unit. New staff and repeat logins share its dates.
alter table public.organizations
  add column desk_plan text not null default 'subscription'
    check (desk_plan in ('subscription','enterprise','disabled')),
  add column desk_trial_started_at timestamptz,
  add column desk_paid_until timestamptz;
-- Preserve existing entitlements. Free organizations had no Desk access before this rollout.
update public.organizations
 set desk_plan = case when plan in ('plus','pro') and lifetime then 'enterprise'
                      when plan = 'free' then 'disabled'
                      else 'subscription' end;
-- Existing paid teams without an end date need an explicit entitlement before rollout.
do $$ begin
 if exists(select from public.organizations where plan in ('plus','pro') and not lifetime) then
   raise exception 'Check existing paid Desk expiry dates before rollout';
 end if;
end $$;
revoke insert,update,delete on public.organizations from public,anon,authenticated;

create function public.elloling_desk_status(start_trial boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  team uuid := bgoc_private.org();
  o public.organizations%rowtype;
  deadline timestamptz;
  moment timestamptz;
begin
  if team is null or not exists(
    select from public.employee_profiles where id=auth.uid() and organization_id=team
      and active and role in ('admin','employee','technician')
  ) then return jsonb_build_object('state','unavailable'); end if;
  if start_trial then
    update public.organizations set desk_trial_started_at=clock_timestamp()
     where id=team and active and desk_plan='subscription'
     and desk_trial_started_at is null and desk_paid_until is null;
  end if;
  select * into o from public.organizations where id=team and active;
  if not found or o.desk_plan='disabled' then return jsonb_build_object('state','unavailable'); end if;
  if o.desk_plan='enterprise' then return jsonb_build_object('state','enterprise'); end if;
  moment:=clock_timestamp();
  if o.desk_paid_until is null and o.desk_trial_started_at is null then
    return jsonb_build_object('state','ready');
  end if;
  deadline:=greatest(o.desk_trial_started_at + interval '168 hours',o.desk_paid_until);
  return jsonb_build_object('state',case
     when deadline<=moment then 'locked'
     when o.desk_paid_until>moment then 'paid'
     when o.desk_trial_started_at<=moment then 'trial'
     else 'locked' end,'until',deadline,'serverTime',moment);
end $$;
revoke all on function public.elloling_desk_status(boolean) from public,anon;
grant execute on function public.elloling_desk_status(boolean) to authenticated;

-- Preserve the session, active organization and administrator MFA checks in org().
create or replace function bgoc_private.desk_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select from public.employee_profiles p join public.organizations o on o.id=p.organization_id
   where p.id=auth.uid() and p.active and o.active and o.id=bgoc_private.org()
     and p.role in ('admin','employee','technician') and
     (o.desk_plan='enterprise' or (o.desk_plan='subscription' and
       (o.desk_paid_until>statement_timestamp() or
         (o.desk_trial_started_at<=statement_timestamp() and
          o.desk_trial_started_at+interval '168 hours'>statement_timestamp()))))
 )
$$;
revoke all on function bgoc_private.desk_allowed() from public,anon;
grant execute on function bgoc_private.desk_allowed() to authenticated;
alter policy tech_insert on public.technicians
 with check (organization_id=bgoc_private.org() and bgoc_private.admin() and bgoc_private.desk_allowed());
notify pgrst, 'reload schema';
commit;
