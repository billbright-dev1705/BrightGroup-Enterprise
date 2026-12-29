begin;
set local lock_timeout='5s';
-- Only the server can request this report, using the validated visit and Auth session.
create function bgoc_private.platform_activity(key_hash text,auth_session uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists (
   select from billingsys.visits v
    join billingsys.access_accounts a on a.uid::text=v.actor
    join billingsys.operator_allowlist x on x.email=a.email
    join auth.users u on u.id=a.uid and lower(u.email)=a.email and u.email_confirmed_at is not null
    join auth.sessions s on s.user_id=a.uid and s.id=auth_session
   where v.session_key=key_hash and v.expires>now() and not v.closed and a.enabled and a.kind='operator'
     and (s.not_after is null or s.not_after>now())
 ) then return null;end if;
 with stores as (
  select c.actor,shop.value as data from billingsys.companies c
  left join billingsys.shops s on s.owner_id=case when c.actor like 'user\_%' then c.actor
    else 'user_BGEMAIL'||replace(c.actor,'-','') end
  cross join lateral (
    select s.state as value union all
    select item->'state' from jsonb_array_elements(case when jsonb_typeof(s.state->'stores')='array'
     then s.state->'stores' else '[]'::jsonb end) item
  ) shop
 ), catalog as (
  select a.actor,count(item) products,count(item) filter(where item->>'archived'='true') archived
  from stores a left join lateral jsonb_array_elements(case when jsonb_typeof(a.data->'products')='array'
   then a.data->'products' else '[]'::jsonb end) item on true group by a.actor
 ), seats as (
   select organization_id,count(*) filter(where active) as users,count(*) filter(where active and role='technician') technicians
   from public.employee_profiles where role in ('admin','employee','technician') group by organization_id
 ), volume as (
   select organization_id,count(*) tickets,count(*) filter(where status not in ('Closed','Resolved','Cancelled')) outstanding
   from public.tickets group by organization_id
 ), teams as (
   select o.id,o.name,
    case when not o.active then 'Disabled'
         when o.desk_plan='enterprise' then 'Enterprise'
         when o.desk_paid_until>now() then 'Paid'
         when o.desk_trial_started_at is null and o.desk_paid_until is null then 'Not started'
         when o.desk_trial_started_at<=now() and o.desk_trial_started_at+interval '168 hours'>now() then 'Trial'
         else 'Locked' end as status,
    o.desk_paid_until as paid_until,o.desk_trial_started_at+interval '168 hours' as trial_end,
    coalesce(s.users,0) as users,coalesce(s.technicians,0) as technicians,
    coalesce(v.tickets,0) as tickets,coalesce(v.outstanding,0) as outstanding
   from public.organizations o left join seats s on s.organization_id=o.id left join volume v on v.organization_id=o.id
   where o.desk_plan in ('subscription','enterprise')
 )
 select jsonb_build_object('catalog',coalesce((select jsonb_agg(to_jsonb(c)) from catalog c),'[]'::jsonb),
   'teams',coalesce((select jsonb_agg(to_jsonb(t) order by t.name,t.id) from teams t),'[]'::jsonb)) into result;
 return result;
end $$;
create function public.billingsys_activity(key_hash text,auth_session uuid) returns jsonb
 language sql stable security invoker set search_path='' as $$select bgoc_private.platform_activity(key_hash,auth_session)$$;
revoke all on function public.billingsys_activity(text,uuid),bgoc_private.platform_activity(text,uuid) from public,anon,authenticated;
grant execute on function public.billingsys_activity(text,uuid),bgoc_private.platform_activity(text,uuid) to service_role;
notify pgrst,'reload schema';
commit;
