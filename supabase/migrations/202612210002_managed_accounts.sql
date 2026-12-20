-- BillingSys managed access. These records are never exposed to browser roles.
create table billingsys.access_accounts(
 uid uuid primary key references auth.users(id) on delete cascade,
 email text not null unique,
 kind text not null check(kind in ('operator','merchant','test')),
 created_at timestamptz not null default now(),
 created_by uuid,
 enabled boolean not null default true
);
create table billingsys.operator_allowlist(email text primary key);
create table billingsys.visits(
 session_key text primary key,
 actor text not null,
 started timestamptz not null default now(),
 expires timestamptz not null,
 closed boolean not null default false
);
create index visits_actor_time on billingsys.visits(actor,started desc);
alter table billingsys.visits enable row level security;
alter table billingsys.operator_allowlist enable row level security;
alter table billingsys.access_accounts enable row level security;
revoke all on billingsys.visits,billingsys.operator_allowlist,billingsys.access_accounts from public,anon,authenticated;
grant select,insert,update on billingsys.visits to service_role;
grant select,insert on billingsys.access_accounts to service_role;
grant select on billingsys.operator_allowlist to service_role;

create function public.billingsys_access(op text, key_hash text, account_id uuid default null, address text default null, actor_id text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a billingsys.access_accounts; v billingsys.visits;
begin
 if op='allowed' then
   return jsonb_build_object('allowed',exists(select 1 from billingsys.operator_allowlist where email=address));
 end if;
 if key_hash is null or length(key_hash)<>64 then return null; end if;
 if op='clerk' then
   insert into billingsys.visits(session_key,actor,expires) values(key_hash,actor_id,now()+interval '1 hour') on conflict do nothing;
   return '{}'::jsonb;
 end if;
 if op in ('login','owner') then
   if op='owner' then
     if not exists(select 1 from billingsys.operator_allowlist where email=address) then return null; end if;
     insert into billingsys.access_accounts(uid,email,kind) values(account_id,address,'operator') on conflict do nothing;
   end if;
   select * into a from billingsys.access_accounts where uid=account_id and email=address and enabled;
   if not found or (op='owner')<>(a.kind='operator') then return null; end if;
   insert into billingsys.visits(session_key,actor,expires) values(key_hash,a.uid::text,now()+interval '1 hour') on conflict do nothing;
 elsif op='logout' then
   update billingsys.visits set closed=true where session_key=key_hash;
   return '{}'::jsonb;
 else
   select * into v from billingsys.visits where session_key=key_hash and expires>now() and not closed;
   if not found then return null; end if;
   select * into a from billingsys.access_accounts where uid::text=v.actor and enabled;
   if not found then return null; end if;
 end if;
 if a.kind='operator' and not exists(select 1 from billingsys.operator_allowlist where email=a.email) then return null; end if;
 if not exists(select 1 from billingsys.visits where session_key=key_hash and actor=a.uid::text and expires>now() and not closed) then return null; end if;
 if op in ('register','overview') and a.kind<>'operator' then return null; end if;
 if op='register' then
   if exists(select 1 from billingsys.operator_allowlist where email=address) then return null; end if;
   insert into billingsys.access_accounts(uid,email,kind,created_by) values(account_id,address,'merchant',a.uid);
 end if;
 if op='overview' then
   return (with members as (
     select uid::text as actor,email as label,kind,created_at as joined from billingsys.access_accounts where kind<>'operator'
     union all select owner_id, 'Phone shop '||right(owner_id,6),'merchant',created_at from billingsys.shops where owner_id not like 'user_BGEMAIL%'
   ), activity as (
     select m.*, count(v.session_key) as logins,max(v.started) as last_login from members m left join billingsys.visits v on v.actor=m.actor group by m.actor,m.label,m.kind,m.joined
   ) select jsonb_build_object('joined',count(*) filter(where kind='merchant'),
     'logged',count(*) filter(where kind='merchant' and last_login is not null),
     'today',count(*) filter(where kind='merchant' and last_login>=date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
     'tests',count(*) filter(where kind='test'),
     'recent',coalesce((select jsonb_agg(to_jsonb(x)-'actor') from (select * from activity order by joined desc limit 100) x),'[]'::jsonb)) from activity);
 end if;
 return jsonb_build_object('uid',a.uid,'kind',a.kind);
end $$;
revoke all on function public.billingsys_access(text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.billingsys_access(text,text,uuid,text,text) to service_role;
