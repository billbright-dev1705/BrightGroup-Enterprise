begin;
-- One subscription per product, one unique bank reference across both.
alter table billingsys.plus_orders add column product text not null default 'billing'
  check(product in ('billing','desk') and (product='billing' or months=1));
alter table billingsys.plus_orders drop column amount;
alter table billingsys.plus_orders add column amount int generated always as
  (case when product='desk' then 29900 when months=1 then 39900 else 179400 end) stored;
drop index billingsys.plus_active;
create unique index plus_active on billingsys.plus_orders(merchant,product) where status in ('Open','Pending');

create table billingsys.product_trials(
  uid uuid not null references auth.users(id) on delete cascade,
  product text not null check(product in ('billing','desk')),
  started timestamptz not null default now(),primary key(uid,product)
);
alter table billingsys.product_trials enable row level security;
revoke all on billingsys.product_trials from public,anon,authenticated;
grant select,insert on billingsys.product_trials to service_role;
insert into billingsys.product_trials select uid,'billing',created_at from billingsys.access_accounts where kind='merchant';
drop function public.billingsys_plan(text,text,uuid,int,text,int);
create function public.billingsys_plan(key_hash text, op text, oid uuid default null, term int default null, ref text default null, matched int default null, sku text default 'billing')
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
 if sku is null or sku not in ('desk','billing') or who is null then return null; end if;
 if identity_row->>'kind'='operator' then
  if op in ('approve','reject') then
   select * into item from billingsys.plus_orders where id=oid for update;
   if not found or item.status<>'Pending' then return jsonb_build_object('problem','changed'); end if;
   if op='approve' then
    if matched is distinct from item.amount or ref is distinct from item.utr then return jsonb_build_object('problem','match'); end if;
    select * into strict customer from billingsys.access_accounts where uid=item.merchant and kind='merchant' and enabled;
    select greatest(now(),(select started from billingsys.product_trials where uid=item.merchant and product=item.product)+interval '7 days',max(valid_until)) + make_interval(months=>item.months)
      into expires_at from billingsys.plus_orders where merchant=item.merchant and product=item.product and status='Approved';
   end if;
   update billingsys.plus_orders set status=case when op='approve' then 'Approved' else 'Rejected' end,reviewed=now(),reviewer=who,valid_until=expires_at where id=oid;
  elsif op is distinct from 'review' then return null; end if;
  return jsonb_build_object('payments',coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'actor',merchant,'product',product,'months',months,'amount',amount,'status',status,'utr',utr,'submitted',submitted,'reviewed',reviewed,'until',valid_until) order by submitted desc)
    from billingsys.plus_orders where status in ('Pending','Approved','Rejected')),'[]'::jsonb));
 end if;
 if identity_row->>'kind' is distinct from 'merchant' then return null; end if;
 select * into strict customer from billingsys.access_accounts where uid=who and enabled and kind='merchant';
 if op='start' then
   insert into billingsys.product_trials(uid,product) values(who,sku) on conflict do nothing;
   op:='plan';
 end if;
 select started+interval '7 days' into trial_end from billingsys.product_trials where uid=who and product=sku;
 if trial_end is null then return jsonb_build_object('active',false,'unstarted',true,'orders','[]'::jsonb); end if;
 select max(valid_until) into expires_at from billingsys.plus_orders where merchant=who and product=sku;
 if op='access' then return jsonb_build_object('active',greatest(trial_end,expires_at)>now()); end if;
 if op='open' then
  if (sku='desk' and term<>1) or term is null or term not in (1,6) or not exists(select from billingsys.collection_account) then return null; end if;
  if (select count(*) from billingsys.plus_orders where merchant=who and product=sku and created>now()-interval '1 hour')>=12 then return jsonb_build_object('problem','limit'); end if;
  insert into billingsys.plus_orders(merchant,months,product) values(who,term,sku) on conflict do nothing;
 elsif op in ('submit','cancel') then
  if op='submit' then
   if ref is null or ref !~ '^[0-9]{12}$' then return null; end if;
   update billingsys.plus_orders set utr=ref,submitted=now(),status='Pending' where merchant=who and product=sku and id=oid and status='Open';
  else
   update billingsys.plus_orders set status='Cancelled' where merchant=who and product=sku and id=oid and status='Open';
  end if;
  if not found then return jsonb_build_object('problem','changed'); end if;
 elsif op is distinct from 'plan' then return null; end if;
 if exists(select from billingsys.plus_orders where merchant=who and product=sku and status='Open') then
  select jsonb_build_object('vpa',vpa,'payee',payee) into pay from billingsys.collection_account;
 end if;
 return jsonb_build_object('active',greatest(trial_end,expires_at)>now(),'trialEnd',trial_end,'until',expires_at,'account',pay,
  'orders',coalesce((select jsonb_agg(to_jsonb(r) order by r.created desc) from
   (select id,created,product,months,amount,status,utr,valid_until as until from billingsys.plus_orders
    where merchant=who and product=sku and status<>'Cancelled' order by created desc limit 30) r),'[]'::jsonb));
exception when unique_violation then return jsonb_build_object('problem','reference');
end $$;
revoke all on function public.billingsys_plan(text,text,uuid,int,text,int,text) from public,anon,authenticated;
grant execute on function public.billingsys_plan(text,text,uuid,int,text,int,text) to service_role;
notify pgrst,'reload schema';

-- Private Desk memberships. Pending invites expire and only the verified recipient can accept.
create table billingsys.desk_staff (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null,
 email text not null check (email=lower(btrim(email)) and length(email) between 3 and 254),
 display_name text not null check (length(btrim(display_name)) between 1 and 80),
 member_id uuid references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(workspace_id,email), unique(workspace_id,member_id)
);
create index desk_member_identity on billingsys.desk_staff(member_id);
create index desk_pending_identity on billingsys.desk_staff(email) where member_id is null;
alter table billingsys.desk_staff enable row level security;
revoke all on billingsys.desk_staff from public,anon,authenticated,service_role;

create or replace function billingsys.clear_unpaid_trials()
returns integer language plpgsql security invoker set search_path='' as $$
declare target record; shop_key text; removed integer:=0;
begin
 for target in
   select a.uid,a.email from billingsys.access_accounts a
    join auth.users u on u.id=a.uid and lower(u.email)=a.email
    where a.kind='merchant' and a.created_at <= now()-interval '408 hours'
      -- A verified staff login can exist without ever opening a personal trial.
      and exists(select from billingsys.product_trials t where t.uid=a.uid)
      and not exists(select from billingsys.product_trials t where t.uid=a.uid and t.started>now()-interval '408 hours')
      and not exists(select from billingsys.plus_orders po where po.merchant=a.uid and po.status in ('Approved','Pending'))
      and not exists(select from billingsys.subscription_months m where m.actor=a.uid::text and m.status='Paid')
      and not exists(select from billingsys.desk_staff ds where ds.member_id=a.uid or (ds.member_id is null and ds.email=a.email and ds.created_at>now()-interval '7 days'))
      and not exists(select from public.employee_profiles e where e.id=a.uid)
      and not exists(select from billingsys.operator_allowlist o where o.email=a.email)
    order by a.created_at limit 100 for update of a,u skip locked
 loop
   perform 1 from billingsys.plus_orders where merchant=target.uid for update;
   if exists(select from billingsys.product_trials t where t.uid=target.uid and t.started>now()-interval '408 hours')
      or exists(select from billingsys.plus_orders where merchant=target.uid and status in ('Approved','Pending'))
      or exists(select from billingsys.subscription_months where actor=target.uid::text and status='Paid')
      or exists(select from billingsys.desk_staff ds where ds.member_id=target.uid or (ds.member_id is null and ds.email=target.email and ds.created_at>now()-interval '7 days'))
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

create table billingsys.workspaces (
 owner_id uuid references auth.users(id) on delete cascade,
 product text check(product in ('desk','billing')),
 public_id uuid not null unique default gen_random_uuid(),
 details jsonb not null, logo text, published boolean not null default false,
 primary key(owner_id,product)
);
alter table billingsys.desk_staff add foreign key(workspace_id) references billingsys.workspaces(public_id) on delete cascade;
create table billingsys.incidents (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 details jsonb not null,
 created timestamptz not null default now(),
 modified timestamptz not null default now(),
 revision int not null default 1,
 history jsonb not null default '[]'
);
create index incident_owner on billingsys.incidents(owner_id,id desc);
alter table billingsys.workspaces enable row level security;
alter table billingsys.incidents enable row level security;
revoke all on billingsys.workspaces,billingsys.incidents from public,anon,authenticated;
create function public.billingsys_support(key_hash text,sku text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 ident jsonb:=public.billingsys_access('session',key_hash);
 who uuid:=(ident->>'uid')::uuid;
 actor uuid:=who;
 actor_email text;
 target_workspace uuid:=(payload->>'workspace')::uuid;
 staff_key uuid;
 staff_name text;
 manager boolean:=true;
 plus boolean;
 operation text:=payload->>'op';
 row_id bigint;
 prior billingsys.incidents;
 entry jsonb;
begin
 if who is null or ident->>'kind' not in ('merchant','test') or sku not in ('billing','desk') then return null; end if;
 select lower(u.email) into actor_email from auth.users u
   join billingsys.access_accounts a on a.uid=u.id and a.email=lower(u.email) and a.enabled
   where u.id=actor and u.email_confirmed_at is not null and u.deleted_at is null;
 if not found or actor_email is null then return null; end if;
 if sku='billing' and (target_workspace is not null or operation not in ('load','profile')) then return null; end if;

 -- Discover only the caller's invitations. No company details beyond the label.
 if operation='teams' then
   return jsonb_build_object('teams',coalesce((select jsonb_agg(jsonb_build_object(
     'key',w.public_id,'company',w.details->>'company','pending',d.member_id is null,'invitation',d.id) order by d.created_at desc)
     from billingsys.desk_staff d join billingsys.workspaces w on w.public_id=d.workspace_id and w.product='desk'
     join billingsys.access_accounts a on a.uid=w.owner_id and a.enabled
     where d.email=actor_email and (d.member_id=actor or (d.member_id is null and d.created_at>now()-interval '7 days'))),'[]'::jsonb));
 end if;
 if target_workspace is not null then
   if sku<>'desk' or operation not in ('accept','load','create','edit') then return null; end if;
   manager:=false;
   select w.owner_id into who from billingsys.workspaces w where w.public_id=target_workspace and w.product='desk';
   if not found or who=actor then return null; end if;
 end if;
 select a.kind='test' into plus from billingsys.access_accounts a where a.uid=who and a.enabled and a.kind in ('merchant','test');
 if not found then return null; end if;
 plus:=plus or exists(select from billingsys.plus_orders
   where merchant=who and product=sku and status='Approved' and valid_until>now());
 if not plus and not exists(select from billingsys.product_trials where uid=who and product=sku and started>now()-interval '7 days') then return null; end if;
 if not manager then
   if operation='accept' then
     update billingsys.desk_staff d set member_id=actor
       where d.workspace_id=target_workspace and d.id=(payload->>'invitation')::uuid
       and d.email=actor_email and d.member_id is null and d.created_at>now()-interval '7 days';
     if not found then return null; end if;
     return '{"ok":true}';
   end if;
   -- A revocation and an in-flight ticket edit must serialize on the same membership row.
   select d.display_name into staff_name from billingsys.desk_staff d where d.workspace_id=target_workspace
     and d.member_id=actor and d.email=actor_email for share;
   if not found then return null; end if;
 end if;
 if operation in ('add-staff','remove-staff') then
   if not manager or sku<>'desk' then return null; end if;
   select w.public_id into staff_key from billingsys.workspaces w where w.owner_id=actor and w.product='desk' for update;
   if not found then return null; end if;
   if operation='add-staff' then
     if lower(payload->>'email')=actor_email then return '{"problem":"self"}'; end if;
     insert into billingsys.desk_staff(workspace_id,email,display_name)
       values(staff_key,lower(payload->>'email'),payload->>'name')
       on conflict(workspace_id,email) do nothing returning id into staff_key;
     if not found then return '{"problem":"duplicate"}'; end if;
   else
     delete from billingsys.desk_staff d where d.workspace_id=staff_key and d.id=(payload->>'id')::uuid
       and d.member_id is distinct from actor returning d.id into staff_key;
     if not found then return null; end if;
   end if;
   return jsonb_build_object('ok',true,'membership',staff_key);
 elsif operation='profile' then
   insert into billingsys.workspaces(owner_id,product,details) values(who,sku,payload->'details')
   on conflict(owner_id,product) do update set details=excluded.details;
 elsif operation='branding' then
   if not plus then return null; end if;
   update billingsys.workspaces set logo=payload->>'logo',published=(payload->>'published')::boolean
     where owner_id=who and product='desk';
 elsif operation='create' then
   insert into billingsys.incidents(owner_id,details) values(who,payload->'details') returning id into row_id;
 elsif operation='edit' then
   select * into prior from billingsys.incidents where owner_id=who and id=(payload->>'id')::bigint for update;
   if not found or prior.revision is distinct from (payload->>'revision')::int then return '{"conflict":true}'; end if;
   entry:=jsonb_build_object('at',now(),'by',coalesce(staff_name,'Administrator'),'status',payload->'details'->>'status','agent',payload->'details'->>'agent',
     'note',payload->>'note','resolution',payload->'details'->>'resolution','priority',payload->'details'->>'priority');
   update billingsys.incidents set details=payload->'details',history=history||jsonb_build_array(entry),
     revision=revision+1,modified=now() where id=prior.id and owner_id=who returning id into row_id;
 elsif operation<>'load' then return null;
 end if;
 return jsonb_build_object('plus',plus,'saved',row_id,'manager',manager,'staffName',staff_name,
   'staff',case when sku='desk' then coalesce((select jsonb_agg(
     case when manager then jsonb_build_object('id',d.id,'email',d.email,'name',d.display_name,
       'state',case when d.member_id is not null then 'Active' when d.created_at>now()-interval '7 days' then 'Pending' else 'Expired' end)
       else jsonb_build_object('name',d.display_name,'state','Active') end order by d.display_name)
     from billingsys.desk_staff d join billingsys.workspaces w on w.public_id=d.workspace_id
     where w.owner_id=who and w.product='desk' and (manager or d.member_id is not null)),'[]'::jsonb) end,
   'workspace',(select jsonb_build_object('details',case when manager then details else jsonb_build_object('company',details->>'company') end,'logo',case when plus then logo end,
     'published',published and plus,'key',public_id) from billingsys.workspaces where owner_id=who and product=sku),
   'tickets',case when sku='desk' then coalesce((select jsonb_agg(to_jsonb(t) order by t.id desc) from
     (select id,details,revision,created,modified,history from billingsys.incidents where owner_id=who
        and (payload->>'before' is null or id<(payload->>'before')::bigint) order by id desc limit 500) t),'[]'::jsonb) end);
end $$;
create function public.billingsys_portal(site uuid,issue jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ws billingsys.workspaces; ticket bigint;
begin
 select * into ws from billingsys.workspaces w where public_id=site and published and product='desk'
 and exists(select from billingsys.access_accounts a where a.uid=w.owner_id and a.enabled and
   (a.kind='test' or exists(select from billingsys.plus_orders where merchant=a.uid and product='desk' and status='Approved' and valid_until>now())));
 if not found then return null; end if;
 if issue is null then return jsonb_build_object('company',ws.details->>'company','logo',ws.logo); end if;
 insert into billingsys.incidents(owner_id,details) values(ws.owner_id,issue) returning id into ticket;
 return jsonb_build_object('id',ticket);
end $$;
revoke all on function public.billingsys_support(text,text,jsonb),public.billingsys_portal(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.billingsys_support(text,text,jsonb),public.billingsys_portal(uuid,jsonb) to service_role;
commit;
