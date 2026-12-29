begin;
set local lock_timeout='5s';
alter table public.organizations add column desk_domain text, add column desk_only boolean not null default false;
create unique index desk_domain_once on public.organizations(lower(desk_domain)) where desk_domain is not null;
create table bgoc_private.desk_owners(
 organization_id uuid primary key references public.organizations(id), email text unique not null check(email=lower(email))
);
alter table bgoc_private.desk_owners enable row level security;
revoke all on bgoc_private.desk_owners from public,anon,authenticated,service_role;
alter table public.technicians add column email text,add column phone text,
 add column gmail_approved boolean not null default false,
 add column user_id uuid unique references auth.users(id) on delete set null,
 add column approved_by uuid default auth.uid(),
 add unique(organization_id,email);
revoke insert,update,delete on public.technicians from public,anon,authenticated;
grant insert(name,email,phone,gmail_approved) on public.technicians to authenticated;
create function bgoc_private.check_roster() returns trigger language plpgsql security definer set search_path='' as $$
declare domain text;
begin
 new.name=btrim(new.name);
 new.email=lower(btrim(new.email));
 domain=split_part(new.email,'@',2);
 if not bgoc_private.admin() or not bgoc_private.desk_allowed() or new.organization_id is distinct from bgoc_private.org()
 or new.name='' or new.name ~ '[[:cntrl:]]' or new.phone is null or new.phone !~ '^([0-9]{10}|\+[1-9][0-9]{7,14})$'
 or new.email is null or length(new.email)>254 or new.email !~ '^[^@[:space:]]+@[a-z0-9.-]+\.[a-z]{2,}$'
 or (case when domain='gmail.com' then not new.gmail_approved else
  new.gmail_approved or not exists(select from public.organizations where id=new.organization_id and desk_domain=domain) end)
 or exists(select from bgoc_private.desk_owners where email=new.email)
 or exists(select from auth.users where id=auth.uid() and lower(email)=new.email)
 then raise exception 'Invalid technician or domain';end if;
 new.approved_by=auth.uid();
 return new;
end $$;
revoke all on function bgoc_private.check_roster() from public,anon,authenticated;
create trigger check_roster before insert on public.technicians for each row execute function bgoc_private.check_roster();

-- Only an administrator-issued, address-bound invitation can attach a technician.
create function bgoc_private.desk_join(company text,invitation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); addr text; domain text; team uuid; label text; kind text:='admin';
begin
 select lower(email) into addr from auth.users where id=u and email_confirmed_at is not null for update;
 if addr is null or addr not like '%@%.%' or addr like '%.invalid' or auth.jwt()->>'aal' is distinct from 'aal2'
 or not exists(select from auth.mfa_factors where user_id=u and factor_type='totp' and status='verified')
 or not exists(select from auth.sessions where user_id=u and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now()))
 or exists(select from public.employee_profiles where id=u) then raise exception 'Access denied';end if;
 domain=split_part(addr,'@',2);
 select o.id,o.name into team,label from bgoc_private.desk_owners a join public.organizations o on o.id=a.organization_id
 where a.email=addr and o.active;
 if team is not null then
   label='Workspace administrator';
 elsif invitation is not null then
   update public.technicians t set user_id=u from public.organizations o
    where t.id=invitation and t.email=addr and t.user_id is null and o.id=t.organization_id and o.active
    and ((domain='gmail.com' and t.gmail_approved) or domain=o.desk_domain)
    returning t.organization_id,t.name into team,label;
   if team is null then raise exception 'Invalid invitation';end if;
   kind='technician';
 elsif company is null then
   return jsonb_build_object('setup',true,'invitations',coalesce((
    select jsonb_agg(jsonb_build_object('id',t.id,'name',o.name)) from public.technicians t
    join public.organizations o on t.organization_id=o.id and o.active where t.email=addr and t.user_id is null
   ),'[]'::jsonb),'domain',domain);
 else
   label=btrim(company);
   if length(label) not between 2 and 100 or label ~ '[[:cntrl:]]' or domain !~ '^[a-z0-9.-]+\.[a-z]{2,}$'
    or domain in ('hotmail.com','outlook.com','icloud.com','yahoo.com','googlemail.com','proton.me','protonmail.com','live.com')
    then raise exception 'Use your company email or Gmail';end if;
   insert into public.organizations(name,code,desk_domain,desk_only,desk_trial_started_at)
   values(label,'DESK-'||gen_random_uuid(),nullif(domain,'gmail.com'),true,now()) returning id into team;
   insert into bgoc_private.desk_owners values(team,addr);
 end if;
 insert into public.employee_profiles(id,organization_id,username,full_name,role)
 values(u,team,'desk-'||replace(u::text,'-',''),label,kind);
 return jsonb_build_object('joined',true);
end $$;
create function public.elloling_desk_join(company text default null,invitation uuid default null)
 returns jsonb language sql security invoker set search_path='' as $$select bgoc_private.desk_join(company,invitation)$$;
revoke all on function public.elloling_desk_join(text,uuid),bgoc_private.desk_join(text,uuid) from public,anon;
grant execute on function public.elloling_desk_join(text,uuid),bgoc_private.desk_join(text,uuid) to authenticated;

-- Prevent legacy password-only accounts from bypassing invitations in Desk-only teams.
create function bgoc_private.check_membership() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.role='technician' and not exists(select from public.technicians where organization_id=new.organization_id and user_id=new.id))
 or (new.role<>'technician' and exists(select from public.organizations where id=new.organization_id and desk_only)
  and (new.role<>'admin' or not exists(select from bgoc_private.desk_owners a join auth.users u on lower(u.email)=a.email
  where a.organization_id=new.organization_id and u.id=new.id and u.email_confirmed_at is not null)))
 then raise exception 'Invalid membership';end if;
 return new;
end $$;
revoke all on function bgoc_private.check_membership() from public,anon,authenticated;
create trigger check_membership before insert or update of role,organization_id on public.employee_profiles
 for each row execute function bgoc_private.check_membership();

alter table public.tickets add column technician_id uuid references public.technicians(id),add column assignment_id uuid;
create index desk_assignee on public.tickets(organization_id,technician_id);
create function bgoc_private.can_see_assignment(assignee uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.employee_profiles p join auth.users u on p.id=u.id
 where p.id=auth.uid() and p.organization_id=bgoc_private.org() and p.active and
 (p.role in ('admin','employee') or (p.role='technician' and u.email_confirmed_at is not null and exists(
 select from public.technicians t where t.id=assignee and t.user_id=p.id and t.email=lower(u.email) and t.organization_id=p.organization_id))))
$$;
revoke all on function bgoc_private.can_see_assignment(uuid) from public,anon;
grant execute on function bgoc_private.can_see_assignment(uuid) to authenticated;
create policy only_assigned on public.tickets as restrictive for all to authenticated
 using(bgoc_private.can_see_assignment(technician_id)) with check(bgoc_private.can_see_assignment(technician_id));
create policy only_visible_notes on public.ticket_internal_notes as restrictive for select to authenticated
 using(exists(select from public.tickets t where t.id=ticket_id));
create policy only_own_profile on public.technicians as restrictive for select to authenticated
 using(bgoc_private.can_see_assignment(id));
create table bgoc_private.assignment_mail(
 id uuid primary key, ticket_id uuid not null references public.tickets(id) on delete cascade,
 technician_id uuid not null references public.technicians(id),
 state text not null default 'pending' check(state in ('pending','sending','accepted','failed','limited','unknown')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table bgoc_private.assignment_mail enable row level security;
revoke all on bgoc_private.assignment_mail from public,anon,authenticated,service_role;
create function bgoc_private.assign_desk() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not bgoc_private.can_see_assignment(null) then
   if tg_op='INSERT' or (to_jsonb(new)-'status'-'notes') is distinct from (to_jsonb(old)-'status'-'notes')
   then raise exception 'Only progress updates allowed'; end if;
 end if;
 if tg_op='INSERT' and (coalesce(nullif(btrim(new.customer),''),nullif(btrim(new.phone),''),nullif(btrim(new.email),'')) is null
 or btrim(new.subject)='') then raise exception 'Customer and issue required';end if;
 if (tg_op='INSERT' or new.priority is distinct from old.priority) and new.priority not in ('P1 – Critical','P2 – High','P3 – Medium','P4 – Low')
 then raise exception 'Invalid priority';end if;
 if tg_op='INSERT' or new.technician is distinct from old.technician then
   new.technician_id=null; new.assignment_id=null;
   if coalesce(new.technician,'')<>'' then
     select id into strict new.technician_id from public.technicians
      where name=new.technician and organization_id=new.organization_id and email is not null and phone is not null;
     new.assignment_id=gen_random_uuid();
   end if;
 else
   new.technician_id=old.technician_id;new.assignment_id=old.assignment_id;
 end if;
 return new;
end $$;
create trigger desk_assign before insert or update on public.tickets for each row execute function bgoc_private.assign_desk();
create function bgoc_private.queue_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.assignment_id is not null and (tg_op='INSERT' or old.assignment_id is distinct from new.assignment_id) then
  insert into bgoc_private.assignment_mail(id,ticket_id,technician_id) values(new.assignment_id,new.id,new.technician_id);
 end if;
 return new;
end $$;
create trigger desk_email after insert or update on public.tickets for each row execute function bgoc_private.queue_assignment();
revoke all on function bgoc_private.assign_desk(),bgoc_private.queue_assignment() from public,anon,authenticated;

-- The server can claim only the current assignment, once. No address from the client is used.
create function public.billingsys_desk_mail(job uuid,team uuid,result text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare recipient text;
begin
 if result='claim' then
  update bgoc_private.assignment_mail m set state='sending',updated_at=now()
  from public.tickets t join public.technicians a on a.id=t.technician_id and t.organization_id=a.organization_id
  where m.id=job and t.assignment_id=m.id and m.ticket_id=t.id and m.technician_id=a.id and t.organization_id=team and m.state='pending'
  returning a.email into recipient;
 else
  update bgoc_private.assignment_mail m set state=result,updated_at=now() from public.tickets t
   where m.id=job and t.id=m.ticket_id and t.organization_id=team and m.state='sending' and result in ('accepted','limited','failed','unknown');
 end if;
 return jsonb_build_object('email',recipient);
end $$;
alter function public.billingsys_desk_mail(uuid,uuid,text) set schema bgoc_private;
alter function bgoc_private.billingsys_desk_mail(uuid,uuid,text) security definer;
create function public.billingsys_desk_mail(job uuid,team uuid,result text) returns jsonb language sql security invoker set search_path='' as $$
 select bgoc_private.billingsys_desk_mail(job,team,result)
$$;
create function bgoc_private.desk_domain(team uuid,owner_id uuid,domain_name text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 update public.organizations o set desk_domain=domain_name where id=team and active and desk_domain is null
 and domain_name ~ '^[a-z0-9.-]+\.[a-z]{2,}$' and domain_name<>'gmail.com'
 and exists(select from public.employee_profiles where organization_id=o.id and id=owner_id and role='admin' and active);
 return jsonb_build_object('verified',found);
end $$;
create function public.billingsys_desk_domain(team uuid,owner_id uuid,domain_name text) returns jsonb language sql security invoker set search_path='' as $$
 select bgoc_private.desk_domain(team,owner_id,domain_name)
$$;
grant usage on schema bgoc_private to service_role;
revoke all on function public.billingsys_desk_mail(uuid,uuid,text),bgoc_private.billingsys_desk_mail(uuid,uuid,text),
 public.billingsys_desk_domain(uuid,uuid,text),bgoc_private.desk_domain(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.billingsys_desk_mail(uuid,uuid,text),bgoc_private.billingsys_desk_mail(uuid,uuid,text),
 public.billingsys_desk_domain(uuid,uuid,text),bgoc_private.desk_domain(uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
