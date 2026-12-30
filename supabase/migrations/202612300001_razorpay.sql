begin;
-- A checkout belongs to one verified merchant or one Desk organization.
create table billingsys.gateway(
 id uuid primary key default gen_random_uuid(),
 product text not null check(product in ('billing','desk')),
 actor uuid not null, target uuid not null,
 amount int generated always as (case product when 'billing' then 39900 else 49900 end) stored,
 created timestamptz not null default now(), expires timestamptz not null default now()+interval '30 minutes',
 link_id text unique, url text, order_id text unique, payment_id text unique,
 paid_at timestamptz, valid_until timestamptz,
 check(product<>'billing' or actor=target),
 check((paid_at is null)=(valid_until is null) and (payment_id is null)=(paid_at is null) and (order_id is null)=(paid_at is null))
);
create index gateway_owner on billingsys.gateway(product,target,created desc);
alter table billingsys.gateway enable row level security;
revoke all on billingsys.gateway from public,anon,authenticated,service_role;

create function public.billingsys_reserve(product text,actor uuid,target uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r billingsys.gateway;
begin
 if product='billing' then
  if actor is distinct from target then return null; end if;
  perform 1 from billingsys.access_accounts a where a.uid=$2 and a.enabled and a.kind='merchant' for update;
 elsif product='desk' then
  perform 1 from public.organizations o join public.employee_profiles p on p.organization_id=o.id
   where o.id=$3 and p.id=$2 and p.role='admin' and p.active and o.active and o.desk_plan='subscription'
   and (o.desk_trial_started_at is not null or o.desk_paid_until is not null) for update of o;
 else return null; end if;
 if not found then return null; end if;
 select * into r from billingsys.gateway g where g.product=$1 and g.target=$3 order by g.created desc limit 1;
 if found then
  if r.paid_at>now()-interval '2 minutes' then return null; end if;
  if r.paid_at is null and r.expires>now() and r.url is not null then
   return jsonb_build_object('reference',r.id,'url',r.url,'amount',r.amount);
  end if;
  if r.paid_at is null and ((r.url is null and r.created>now()-interval '60 seconds') or
   (r.url is not null and r.expires>now()-interval '2 minutes')) then return null; end if;
 end if;
 insert into billingsys.gateway(product,actor,target) values($1,$2,$3) returning * into r;
 return jsonb_build_object('reference',r.id,'amount',r.amount,'expires',floor(extract(epoch from r.expires)));
end $$;

create function public.billingsys_attach(reference uuid,link text,hosted_url text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if link !~ '^plink_[A-Za-z0-9]+$' or hosted_url !~ '^https://rzp[.](io|in|co)/[a-zA-Z0-9_/-]+$' then return false; end if;
 update billingsys.gateway set link_id=link,url=hosted_url
 where id=reference and link_id is null and created>now()-interval '60 seconds' and paid_at is null;
 return found;
end $$;

create function public.billingsys_capture(reference uuid,link text,provider_order text,payment text,paise int)
returns boolean language plpgsql security definer set search_path='' set timezone='Asia/Kolkata' as $$
declare r billingsys.gateway; deadline timestamptz; start_at timestamptz;
begin
 select * into r from billingsys.gateway g where g.id=reference and g.link_id=link and g.amount=paise for update;
 if not found or provider_order !~ '^order_[a-zA-Z0-9]+$' or payment !~ '^pay_[a-zA-Z0-9]+$' then return false; end if;
 if r.paid_at is not null then return r.payment_id=payment and r.order_id=provider_order; end if;
 if r.product='billing' then
  select a.created_at into strict start_at from billingsys.access_accounts a where a.uid=r.target and a.kind='merchant' for update;
  select greatest(now(),start_at+interval '168 hours',
   (select max(valid_until) from billingsys.plus_orders where merchant=r.target and status='Approved'),
   (select max(valid_until) from billingsys.gateway where product='billing' and target=r.target))+interval '1 month' into deadline;
 else
  update public.organizations set desk_paid_until=greatest(now(),desk_trial_started_at+interval '168 hours',desk_paid_until)+interval '1 month'
   where id=r.target and desk_plan='subscription' returning desk_paid_until into strict deadline;
 end if;
 update billingsys.gateway set order_id=provider_order,payment_id=payment,paid_at=now(),valid_until=deadline,url=null where id=reference;
 return true;
exception when unique_violation then return false;
end $$;

-- Replace the old mutation interface. Historical approvals remain readable.
create or replace function public.billingsys_plan(key_hash text, op text, oid uuid default null, term int default null, ref text default null, matched int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity_row jsonb:=public.billingsys_access('session',key_hash);
 who uuid:=(identity_row->>'uid')::uuid; trial_end timestamptz; deadline timestamptz; history jsonb;
begin
 if who is null then return null; end if;
 if op='review' and identity_row->>'kind'='operator' then
  select jsonb_agg(to_jsonb(x) order by x.reviewed desc) into history from (
    select id,merchant as actor,months,amount,status,submitted,reviewed,valid_until as until,'Previous plan' as provider
     from billingsys.plus_orders where status='Approved'
    union all select id,target,1,amount,'Approved',created,paid_at,valid_until,'Razorpay'
     from billingsys.gateway where product='billing' and paid_at is not null
  ) x;
  return jsonb_build_object('payments',coalesce(history,'[]'::jsonb));
 end if;
 if identity_row->>'kind' is distinct from 'merchant' or op not in ('access','plan') then return null; end if;
 select created_at+interval '168 hours' into strict trial_end from billingsys.access_accounts where uid=who and enabled and kind='merchant';
 select greatest((select max(valid_until) from billingsys.plus_orders where merchant=who and status='Approved'),
  (select max(valid_until) from billingsys.gateway where product='billing' and target=who)) into deadline;
 if op='access' then return jsonb_build_object('active',greatest(trial_end,deadline)>now()); end if;
 select jsonb_agg(to_jsonb(x) order by x.created desc) into history from (
  select id,created,months,amount,status,valid_until as until from billingsys.plus_orders where merchant=who and status='Approved'
  union all select id,created,1,amount,'Approved',valid_until from billingsys.gateway where product='billing' and target=who and paid_at is not null
  order by created desc limit 30
 ) x;
 return jsonb_build_object('active',greatest(trial_end,deadline)>now(),'trialEnd',trial_end,'until',deadline,'orders',coalesce(history,'[]'::jsonb));
end $$;
revoke all on function public.billingsys_reserve(text,uuid,uuid),public.billingsys_attach(uuid,text,text),
 public.billingsys_capture(uuid,text,text,text,int),public.billingsys_plan(text,text,uuid,int,text,int) from public,anon,authenticated;
grant execute on function public.billingsys_reserve(text,uuid,uuid),public.billingsys_attach(uuid,text,text),
 public.billingsys_capture(uuid,text,text,text,int),public.billingsys_plan(text,text,uuid,int,text,int) to service_role;
revoke all on billingsys.collection_account from service_role;
revoke insert,update,delete on billingsys.plus_orders from service_role;

-- Preserve the existing scheduled job, including prior pending claims and payments in flight.
create or replace function billingsys.clear_unpaid_trials()
returns integer language plpgsql security invoker set search_path='' as $$
declare target record; shop_key text; removed integer:=0;
begin
 for target in
   select a.uid,a.email from billingsys.access_accounts a
    join auth.users u on u.id=a.uid and lower(u.email)=a.email
    where a.kind='merchant' and a.created_at <= now()-interval '408 hours'
      and not exists(select from billingsys.plus_orders po where po.merchant=a.uid and po.status in ('Approved','Pending'))
      and not exists(select from billingsys.gateway g where g.product='billing' and g.target=a.uid and (g.paid_at is not null or g.expires>now()-interval '48 hours'))
      and not exists(select from billingsys.subscription_months m where m.actor=a.uid::text and m.status='Paid')
      and not exists(select from public.employee_profiles e where e.id=a.uid)
      and not exists(select from billingsys.operator_allowlist o where o.email=a.email)
    order by a.created_at limit 100 for update of a,u skip locked
 loop
   perform 1 from billingsys.plus_orders where merchant=target.uid for update;
   if exists(select from billingsys.plus_orders where merchant=target.uid and status in ('Approved','Pending'))
      or exists(select from billingsys.gateway g where g.product='billing' and g.target=target.uid and (g.paid_at is not null or g.expires>now()-interval '48 hours'))
      or exists(select from billingsys.subscription_months where actor=target.uid::text and status='Paid')
      or exists(select from public.employee_profiles where id=target.uid)
      or exists(select from billingsys.operator_allowlist where email=target.email)
     then continue; end if;
   shop_key:='user_BGEMAIL'||replace(target.uid::text,'-','');
   delete from billingsys.visits where actor in (target.uid::text,shop_key);
   delete from billingsys.events where owner_id=shop_key;
   delete from billingsys.shops where owner_id=shop_key;
   delete from billingsys.subscription_months where actor=target.uid::text;
   delete from billingsys.plus_orders where merchant=target.uid;
   delete from auth.users where id=target.uid and lower(email)=target.email;
   if not found then raise exception 'Trial identity changed'; end if;
   removed:=removed+1;
 end loop;
 return removed;
end $$;
revoke all on function billingsys.clear_unpaid_trials() from public,anon,authenticated,service_role;
commit;
