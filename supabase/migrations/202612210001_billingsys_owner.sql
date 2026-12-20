-- Separate from staff profiles: a merchant cannot promote themselves in BGOC.
create schema billingsys;
revoke all on schema billingsys from public, anon, authenticated;
grant usage on schema billingsys to service_role;
create table billingsys.shops(
 owner_id text primary key check(owner_id ~ '^user_[A-Za-z0-9]+$'),
 phone_digest text unique not null check(length(phone_digest)=64),
 revision bigint not null default 0,
 state jsonb not null default '{}',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table billingsys.events(
 owner_id text not null references billingsys.shops(owner_id),
 request_id uuid not null,
 revision bigint not null,
 command text not null,
 receipt jsonb,
 created_at timestamptz not null default now(),
 primary key(owner_id,request_id),
 unique(owner_id,revision)
);
create index receipt_history on billingsys.events(owner_id,revision desc) where receipt is not null;
create table billingsys.checks(
 fingerprint text primary key, hits int not null, expires timestamptz not null
);
alter table billingsys.shops enable row level security;
alter table billingsys.events enable row level security;
alter table billingsys.checks enable row level security;
revoke all on all tables in schema billingsys from public, anon, authenticated;
grant select, insert, update on billingsys.shops to service_role;
grant select, insert on billingsys.events to service_role;
grant select, insert, update, delete on billingsys.checks to service_role;

create function public.billingsys_check(p_ip text, p_phone text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 delete from billingsys.checks where expires <= now();
 insert into billingsys.checks as c values(p_ip,1,now()+interval '15 minutes')
 on conflict(fingerprint) do update set hits=c.hits+1 returning hits into n;
 if n>8 then return '{"limited":true}'; end if;
 return jsonb_build_object('exists',exists(select 1 from billingsys.shops where phone_digest=p_phone));
end $$;

create function public.billingsys_read(p_owner text,p_phone text,p_before bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s billingsys.shops;
begin
 insert into billingsys.shops(owner_id,phone_digest) values(p_owner,p_phone) on conflict(owner_id) do nothing;
 select * into strict s from billingsys.shops where owner_id=p_owner for share;
 if s.phone_digest<>p_phone then return '{"conflict":true}'; end if;
 return jsonb_build_object('version',s.revision,'state',case when p_before is null then s.state else null end,
   'history',coalesce((select jsonb_agg(q order by q.revision desc) from
    (select revision,receipt from billingsys.events where owner_id=p_owner and receipt is not null
     and (p_before is null or revision<p_before) order by revision desc limit 100) q),'[]'::jsonb));
exception when unique_violation then return '{"conflict":true}';
end $$;

-- Check the revision while holding the owner row lock. Only one writer can win.
create function public.billingsys_commit(p_owner text,p_phone text,p_request uuid,p_version bigint,
 p_command text,p_state jsonb,p_receipt jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s billingsys.shops; e billingsys.events;
begin
 select * into strict s from billingsys.shops where owner_id=p_owner and phone_digest=p_phone for update;
 select * into e from billingsys.events where owner_id=p_owner and request_id=p_request;
 if found then return jsonb_build_object('duplicate',true,'receipt',e.receipt); end if;
 if s.revision<>p_version then return '{"stale":true}'; end if;
 if jsonb_typeof(p_state)<>'object' or octet_length(p_state::text)>1500000 then raise exception 'Invalid shop size'; end if;
 update billingsys.shops set revision=revision+1,state=p_state,updated_at=now() where owner_id=p_owner;
 insert into billingsys.events(owner_id,request_id,revision,command,receipt)
 values(p_owner,p_request,s.revision+1,p_command,p_receipt);
 return jsonb_build_object('version',s.revision+1,'receipt',p_receipt);
end $$;
revoke all on function public.billingsys_check(text,text),public.billingsys_read(text,text,bigint),
 public.billingsys_commit(text,text,uuid,bigint,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.billingsys_check(text,text),public.billingsys_read(text,text,bigint),
 public.billingsys_commit(text,text,uuid,bigint,text,jsonb,jsonb) to service_role;

create function public.billingsys_event(p_owner text,p_request uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('revision',e.revision,'receipt',e.receipt)
  from billingsys.events e where e.owner_id=p_owner and e.request_id=p_request;
$$;
revoke all on function public.billingsys_event(text,uuid) from public,anon,authenticated;
grant execute on function public.billingsys_event(text,uuid) to service_role;
