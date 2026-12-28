begin;
set local lock_timeout='5s';
-- Only the user's own profile remains visible during the MFA challenge.
create or replace function bgoc_private.org() returns uuid language sql stable security definer set search_path='' as $$
 select p.organization_id from public.employee_profiles p join public.organizations o on o.id=p.organization_id
 where p.id=auth.uid() and p.active and o.active and auth.jwt()->>'aal'='aal2'
 and exists(select from auth.mfa_factors f where f.user_id=p.id and f.status='verified' and f.factor_type='totp')
 and exists(select from auth.sessions s where s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
   and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function bgoc_private.org() from public,anon;
grant execute on function bgoc_private.org() to authenticated;
-- Only the invoker wrapper is in a Data API schema. The private implementation
-- checks the caller's live session, membership and role before any trial write.
alter function public.elloling_desk_status(boolean) set schema bgoc_private;
create function public.elloling_desk_status(start_trial boolean default false)
 returns jsonb language sql security invoker set search_path='' as $$
 select bgoc_private.elloling_desk_status(start_trial)
$$;
revoke all on function public.elloling_desk_status(boolean) from public,anon;
grant execute on function public.elloling_desk_status(boolean) to authenticated;

create table public.ticket_internal_notes(
 ticket_id uuid primary key references public.tickets(id) on delete cascade,
 organization_id uuid not null references public.organizations(id),
 entries jsonb not null check(jsonb_typeof(entries)='array' and jsonb_array_length(entries)<=300 and octet_length(entries::text)<=150000)
);
alter table public.ticket_internal_notes enable row level security;
revoke all on public.ticket_internal_notes from public,anon,authenticated;
grant select on public.ticket_internal_notes to authenticated;
create policy staff_only on public.ticket_internal_notes for select to authenticated
 using(organization_id=(select bgoc_private.org()) and (select bgoc_private.desk_allowed()));
create index ticket_notes_org on public.ticket_internal_notes(organization_id);
insert into public.ticket_internal_notes select id,organization_id,notes from public.tickets where notes<>'[]'::jsonb;
update public.tickets set notes='[]'::jsonb where notes<>'[]'::jsonb;
-- Incoming staff updates carry a single new note. Keep the public ticket empty.
create function bgoc_private.append_ticket_note() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.notes='[]'::jsonb then return new; end if;
 if tg_op<>'UPDATE' or new.organization_id is distinct from bgoc_private.org() or not bgoc_private.desk_allowed()
   or jsonb_typeof(new.notes)<>'array' or jsonb_array_length(new.notes)<>1
   or jsonb_typeof(new.notes->0->'text') is distinct from 'string' or length(new.notes->0->>'text')>1300
 then raise exception 'Invalid staff note'; end if;
 insert into public.ticket_internal_notes as n(ticket_id,organization_id,entries)
 values(old.id,old.organization_id,jsonb_build_array(jsonb_build_object('at',now(),'text',new.notes->0->>'text')))
 on conflict(ticket_id) do update set entries=n.entries||excluded.entries;
 new.notes:='[]'::jsonb;
 return new;
end $$;
revoke all on function bgoc_private.append_ticket_note() from public,anon,authenticated;
create trigger separate_notes before insert or update of notes on public.tickets
 for each row execute function bgoc_private.append_ticket_note();

create table bgoc_private.claim_audit(
 id bigint generated always as identity primary key, claim_id uuid not null,
 operation text not null, state text not null, actor uuid, at timestamptz not null default now()
);
alter table bgoc_private.claim_audit enable row level security;
revoke all on bgoc_private.claim_audit from public,anon,authenticated,service_role;
create function bgoc_private.log_claim() returns trigger language plpgsql security definer set search_path='' as $$
declare r billingsys.plus_orders%rowtype;
begin
 if tg_op='DELETE' then r:=old; else r:=new; end if;
 insert into bgoc_private.claim_audit(claim_id,operation,state,actor)
 values(r.id,tg_op,r.status,coalesce(auth.uid(),r.reviewer,r.merchant));
 return null;
end $$;
revoke all on function bgoc_private.log_claim() from public,anon,authenticated;
create trigger claim_changes after insert or update or delete on billingsys.plus_orders
 for each row execute function bgoc_private.log_claim();
notify pgrst,'reload schema';
commit;
