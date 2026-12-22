begin;
create table billingsys.collection_account(
 singleton boolean primary key default true check(singleton),
 vpa text not null, payee text not null
);
-- Populate this singleton privately during deployment, never in source control.
create table billingsys.plus_orders(
 id uuid primary key default gen_random_uuid(),
 merchant uuid not null references billingsys.access_accounts(uid),
 months int not null check(months in (1,6)),
 amount int generated always as (case months when 1 then 39900 else 179400 end) stored,
 status text not null default 'Open' check(status in ('Open','Pending','Approved','Rejected','Cancelled')),
 created timestamptz not null default now(), utr text check(utr ~ '^[0-9]{12}$'),
 submitted timestamptz, reviewed timestamptz, reviewer uuid, valid_until timestamptz,
 check ((status='Approved')=(valid_until is not null)),
 check ((status in ('Pending','Approved','Rejected'))=(utr is not null)),
 check ((status in ('Approved','Rejected'))=(reviewer is not null))
);
create unique index plus_active on billingsys.plus_orders(merchant) where status in ('Open','Pending');
create unique index plus_reference on billingsys.plus_orders(utr) where status in ('Pending','Approved');
create index plus_history on billingsys.plus_orders(merchant,created desc);
alter table billingsys.collection_account enable row level security;
alter table billingsys.plus_orders enable row level security;
revoke all on billingsys.collection_account,billingsys.plus_orders from public,anon,authenticated;
grant select on billingsys.collection_account to service_role;
grant select,insert,update on billingsys.plus_orders to service_role;

create function public.billingsys_plan(key_hash text, op text, oid uuid default null, term int default null, ref text default null, matched int default null)
returns jsonb language plpgsql security invoker set search_path='' set timezone='Asia/Kolkata' as $$
declare
 identity_row jsonb:=public.billingsys_access('session',key_hash);
 who uuid:=(identity_row->>'uid')::uuid;
 customer billingsys.access_accounts;
 item billingsys.plus_orders;
 expires_at timestamptz;
 trial_end timestamptz;
 pay jsonb;
begin
 if who is null then return null; end if;
 if identity_row->>'kind'='operator' then
  if op in ('approve','reject') then
   select * into item from billingsys.plus_orders where id=oid for update;
   if not found or item.status<>'Pending' then return jsonb_build_object('problem','changed'); end if;
   if op='approve' then
    if matched is distinct from item.amount or ref is distinct from item.utr then return jsonb_build_object('problem','match'); end if;
    select * into strict customer from billingsys.access_accounts where uid=item.merchant and kind='merchant' and enabled;
    select greatest(now(),customer.created_at+interval '7 days',max(valid_until)) + make_interval(months=>item.months)
      into expires_at from billingsys.plus_orders where merchant=item.merchant and status='Approved';
   end if;
   update billingsys.plus_orders set status=case when op='approve' then 'Approved' else 'Rejected' end,reviewed=now(),reviewer=who,valid_until=expires_at where id=oid;
  elsif op is distinct from 'review' then return null; end if;
  return jsonb_build_object('payments',coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'actor',merchant,'months',months,'amount',amount,'status',status,'utr',utr,'submitted',submitted,'reviewed',reviewed,'until',valid_until) order by submitted desc)
    from billingsys.plus_orders where status in ('Pending','Approved','Rejected')),'[]'::jsonb));
 end if;
 if identity_row->>'kind' is distinct from 'merchant' then return null; end if;
 select * into strict customer from billingsys.access_accounts where uid=who and enabled and kind='merchant';
 trial_end:=customer.created_at+interval '7 days';
 select max(valid_until) into expires_at from billingsys.plus_orders where merchant=who;
 if op='access' then return jsonb_build_object('active',greatest(trial_end,expires_at)>now()); end if;
 if op='open' then
  if term is null or term not in (1,6) or not exists(select from billingsys.collection_account) then return null; end if;
  if (select count(*) from billingsys.plus_orders where merchant=who and created>now()-interval '1 hour')>=12 then return jsonb_build_object('problem','limit'); end if;
  insert into billingsys.plus_orders(merchant,months) values(who,term) on conflict do nothing;
 elsif op in ('submit','cancel') then
  if op='submit' then
   if ref is null or ref !~ '^[0-9]{12}$' then return null; end if;
   update billingsys.plus_orders set utr=ref,submitted=now(),status='Pending' where merchant=who and id=oid and status='Open';
  else
   update billingsys.plus_orders set status='Cancelled' where merchant=who and id=oid and status='Open';
  end if;
  if not found then return jsonb_build_object('problem','changed'); end if;
 elsif op is distinct from 'plan' then return null; end if;
 if exists(select from billingsys.plus_orders where merchant=who and status='Open') then
  select jsonb_build_object('vpa',vpa,'payee',payee) into pay from billingsys.collection_account;
 end if;
 return jsonb_build_object('active',greatest(trial_end,expires_at)>now(),'trialEnd',trial_end,'until',expires_at,'account',pay,
  'orders',coalesce((select jsonb_agg(to_jsonb(r) order by r.created desc) from
   (select id,created,months,amount,status,utr,valid_until as until from billingsys.plus_orders
    where merchant=who and status<>'Cancelled' order by created desc limit 30) r),'[]'::jsonb));
exception when unique_violation then return jsonb_build_object('problem','reference');
end $$;
revoke all on function public.billingsys_plan(text,text,uuid,int,text,int) from public,anon,authenticated;
grant execute on function public.billingsys_plan(text,text,uuid,int,text,int) to service_role;
notify pgrst,'reload schema';
commit;
