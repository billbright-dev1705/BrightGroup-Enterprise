begin;
set local lock_timeout='5s';
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$begin
 if to_regprocedure('extensions.crypt(text,text)') is null then raise exception 'Check pgcrypto schema';end if;
end$$;
alter table public.organizations add column desk_mfa boolean not null default false;
alter table public.tickets add column desk_details jsonb not null default '{}' check(jsonb_typeof(desk_details)='object' and octet_length(desk_details::text)<49152),
 add column revision integer not null default 1,add column modified timestamptz;
grant update(subject,customer,customer_type,phone,email,category,mode,description,desk_details) on public.tickets to authenticated;
create function bgoc_private.version_ticket() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.subject,new.customer,new.customer_type,new.phone,new.email,new.category,new.mode,new.description,new.desk_details)
   is distinct from (old.subject,old.customer,old.customer_type,old.phone,old.email,old.category,old.mode,old.description,old.desk_details)
   and not bgoc_private.admin() then raise exception 'Admin required';end if;
   new.revision=old.revision+1;
 else new.revision=1;
 end if;
 if btrim(new.subject)='' or coalesce(nullif(btrim(new.customer),''),nullif(btrim(new.phone),''),nullif(btrim(new.email),'')) is null
 then raise exception 'Customer and issue required';end if;
 new.modified=clock_timestamp();
 return new;
end$$;
create trigger zz_version_ticket before insert or update on public.tickets for each row execute function bgoc_private.version_ticket();

-- Only a verified password session can enter a dedicated Desk team. Keep prior staff protections.
create function bgoc_private.password_session() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->'amr' @> '[{"method":"password"}]',false)
 and exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null)
 and (auth.jwt()->>'aal'='aal2' or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified' and factor_type='totp'))
$$;
create or replace function bgoc_private.org() returns uuid language sql stable security definer set search_path='' as $$
 select p.organization_id from public.employee_profiles p join public.organizations o on o.id=p.organization_id
 where p.id=auth.uid() and p.active and o.active
 and (not o.desk_only or bgoc_private.password_session())
 and ((auth.jwt()->>'aal'='aal2' and exists(select from auth.mfa_factors f where f.user_id=p.id and f.status='verified' and f.factor_type='totp'))
 or (o.desk_only and not o.desk_mfa))
 and exists(select from auth.sessions s where s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
   and (s.not_after is null or s.not_after>now()))
$$;
create function bgoc_private.desk_policy() returns boolean language sql stable security definer set search_path='' as $$
 select bgoc_private.password_session() and not exists(select from public.employee_profiles p join public.organizations o on o.id=p.organization_id
 where p.id=auth.uid() and (not o.desk_only or o.desk_mfa or not o.active or not p.active))
$$;
create function bgoc_private.change_factor(required boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not bgoc_private.admin() or not bgoc_private.desk_allowed() then raise exception 'Admin required';end if;
 update public.organizations set desk_mfa=required where id=bgoc_private.org() and desk_only;
 if not found then raise exception 'Cannot change shared policy';end if;
 return true;
end$$;

-- Revoke legacy acceptance and direct roster creation. Existing active memberships are untouched.
revoke execute on function public.elloling_desk_join(text,uuid),bgoc_private.desk_join(text,uuid) from public,anon,authenticated;
revoke insert(name,email,phone,gmail_approved) on public.technicians from authenticated;
create table bgoc_private.invite_password(
 tech uuid primary key references public.technicians(id) on delete cascade,
 digest text not null,expires timestamptz not null,attempts smallint not null default 0
);
alter table bgoc_private.invite_password enable row level security;
revoke all on bgoc_private.invite_password from public,anon,authenticated,service_role;
create function bgoc_private.desk_invite(person text,addr text,mobile text,approved boolean,starter text)
returns boolean language plpgsql security definer set search_path='' as $$
declare tech_id uuid;
begin
 if not bgoc_private.admin() or not bgoc_private.desk_allowed() or starter is null or length(starter)<14 or octet_length(starter)>72
 or starter !~ '[A-Z]' or starter !~ '[a-z]' or starter !~ '[0-9]' or starter !~ '[^a-zA-Z0-9[:space:]]'
 then raise exception 'Invalid invitation';end if;
 insert into public.technicians as t(name,email,phone,gmail_approved) values(person,addr,mobile,approved)
 on conflict(organization_id,email) do update set phone=excluded.phone,gmail_approved=excluded.gmail_approved,approved_by=auth.uid()
 where t.name=excluded.name and t.user_id is null returning t.id into tech_id;
 if tech_id is null then raise exception 'Member exists';end if;
 insert into bgoc_private.invite_password values(tech_id,extensions.crypt(starter,extensions.gen_salt('bf',11)),now()+interval '48 hours',0)
 on conflict(tech) do update set digest=excluded.digest,expires=excluded.expires,attempts=0;
 return true;
end$$;
create function bgoc_private.desk_entry(company text,invitation uuid,starter text,expected uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); addr text; domain text; team uuid; label text; kind text:='admin'; secret bgoc_private.invite_password%rowtype;
begin
 select lower(email) into addr from auth.users where id=u and email_confirmed_at is not null for update;
 if addr is null or addr not like '%@%.%' or addr like '%.invalid' or not bgoc_private.password_session()
 or not exists(select from auth.sessions where user_id=u and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now()))
 or exists(select from public.employee_profiles where id=u) then raise exception 'Access denied';end if;
 domain=split_part(addr,'@',2);
 select o.id,o.name into team,label from bgoc_private.desk_owners a join public.organizations o on o.id=a.organization_id
 where a.email=addr and o.active;
 if team is not null then
   label='Workspace administrator';
 elsif invitation is not null then
   select k.* into secret from bgoc_private.invite_password k join public.technicians t on t.id=k.tech
     where t.id=invitation and t.email=addr and t.user_id is null and (expected is null or expected=t.organization_id)
     and k.expires>now() and k.attempts<5 for update of k;
   if not found then return jsonb_build_object('invalid',true);end if;
   if starter is null or octet_length(starter)>72 or extensions.crypt(starter,secret.digest) is distinct from secret.digest then
     update bgoc_private.invite_password set attempts=attempts+1 where tech=invitation;
     return jsonb_build_object('invalid',true);
   end if;
   delete from bgoc_private.invite_password where tech=invitation;
   update public.technicians t set user_id=u from public.organizations o
    where t.id=invitation and t.email=addr and t.user_id is null and o.id=t.organization_id and o.active
    and ((domain='gmail.com' and t.gmail_approved) or domain=o.desk_domain)
    returning t.organization_id,t.name into team,label;
   if team is null then raise exception 'Invalid invitation';end if;
   kind='technician';
 elsif company is null then
   return jsonb_build_object('setup',true,'invitations',coalesce((
    select jsonb_agg(jsonb_build_object('id',t.id,'name',o.name,'workspace',o.id)) from public.technicians t
    join public.organizations o on t.organization_id=o.id and o.active and (expected is null or o.id=expected) where t.email=addr and t.user_id is null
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
 if expected is not null and team<>expected then raise exception 'Wrong workspace';end if;
 insert into public.employee_profiles(id,organization_id,username,full_name,role)
 values(u,team,'desk-'||replace(u::text,'-',''),label,kind);
 return jsonb_build_object('joined',true,'restart',bgoc_private.org() is null);
end $$;
revoke execute on function bgoc_private.password_session(),bgoc_private.version_ticket() from public,anon,authenticated;
create function public.elloling_desk_entry(company text,invitation uuid,starter text,expected uuid) returns jsonb language sql security invoker set search_path='' as $$select bgoc_private.desk_entry(company,invitation,starter,expected)$$;
revoke all on function public.elloling_desk_entry(text,uuid,text,uuid),bgoc_private.desk_entry(text,uuid,text,uuid) from public,anon;
grant execute on function public.elloling_desk_entry(text,uuid,text,uuid),bgoc_private.desk_entry(text,uuid,text,uuid) to authenticated;
create function public.elloling_desk_invite(person text,addr text,mobile text,approved boolean,starter text) returns boolean language sql security invoker set search_path='' as $$select bgoc_private.desk_invite(person,addr,mobile,approved,starter)$$;
revoke all on function public.elloling_desk_invite(text,text,text,boolean,text),bgoc_private.desk_invite(text,text,text,boolean,text) from public,anon;
grant execute on function public.elloling_desk_invite(text,text,text,boolean,text),bgoc_private.desk_invite(text,text,text,boolean,text) to authenticated;
create function public.elloling_desk_policy() returns boolean language sql security invoker set search_path='' as $$select bgoc_private.desk_policy()$$;
revoke all on function public.elloling_desk_policy(),bgoc_private.desk_policy() from public,anon;
grant execute on function public.elloling_desk_policy(),bgoc_private.desk_policy() to authenticated;
create function public.elloling_change_factor(required boolean) returns boolean language sql security invoker set search_path='' as $$select bgoc_private.change_factor(required)$$;
revoke all on function public.elloling_change_factor(boolean),bgoc_private.change_factor(boolean) from public,anon;
grant execute on function public.elloling_change_factor(boolean),bgoc_private.change_factor(boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
