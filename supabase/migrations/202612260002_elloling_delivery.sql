-- Apply after the Desk, managed accounts and retail counter migrations.
begin;
create table billingsys.delivery (
 id uuid primary key default gen_random_uuid(),
 recipient uuid not null references auth.users(id) on delete cascade,
 product text not null check(product in ('desk','billing')),
 org uuid,
 sale uuid,
 invoice jsonb,
 name text,
 email text not null,
 created timestamptz not null default now(),
 expires timestamptz,
 state text not null default 'pending' check(state in ('pending','sending','sent','review','skipped')),
 attempts int not null default 0,
 touched timestamptz not null default now(),
 check ((sale is null and invoice is null and expires is null) or
        (sale is not null and invoice is not null and expires is not null and product='billing'))
);
create unique index welcome_once on billingsys.delivery(recipient,product) where sale is null;
create unique index invoice_once on billingsys.delivery(recipient,sale) where sale is not null;
create index delivery_due on billingsys.delivery(created) where state='pending';
create index delivery_expiry on billingsys.delivery(expires) where expires is not null;
alter table billingsys.delivery enable row level security;
revoke all on billingsys.delivery from public,anon,authenticated,service_role;

-- Only completed sales generate copies. Keep the original event and its private fields in the ledger.
create function billingsys.capture_invoice() returns trigger language plpgsql security definer set search_path='' as $$
declare
 actor uuid; org_id uuid; bill jsonb; items jsonb;
begin
 if tg_table_schema='billingsys' then
   if new.owner_id !~ '^user_BGEMAIL[0-9a-f]{32}$' then return new; end if;
   actor:=substr(new.owner_id,13)::uuid;
   if not exists(select from billingsys.access_accounts where uid=actor and enabled and kind='merchant') then return new; end if;
   bill:=new.receipt;
 else
   actor:=new.cashier;
   org_id:=new.organization_id;
   bill:=jsonb_build_object('number',new.number,'lines',new.lines,'subtotal',new.total_paise,'total',new.total_paise,
      'shop',jsonb_build_object('name',(select name from public.organizations where id=org_id)));
 end if;
 select jsonb_agg(jsonb_build_object('name',x->>'name','qty',x->'qty','price',coalesce(x->'price',x->'price_paise')) order by n)
 into items from jsonb_array_elements(bill->'lines') with ordinality as lines(x,n);
 insert into billingsys.delivery(recipient,product,org,sale,invoice,email,created,expires)
 select actor,'billing',org_id,new.request_id,jsonb_build_object(
   'shop',bill#>>'{shop,name}','number',bill->>'number','created',new.created_at,
   'lines',items,'subtotal',bill->'subtotal','discount',coalesce(bill->'reduction','0'::jsonb),
   'tax',coalesce(bill->'tax','0'::jsonb),'total',bill->'total'),
   lower(u.email),new.created_at,new.created_at+interval '1080 hours'
 from auth.users u where u.id=actor and u.email_confirmed_at is not null and u.deleted_at is null
   and u.email is not null and u.email not ilike '%@employees.brightgroup.invalid'
 on conflict do nothing;
 return new;
end $$;
revoke all on function billingsys.capture_invoice() from public,anon,authenticated;
create trigger capture_sale after insert on billingsys.events for each row
 when (new.command='sale' and new.receipt is not null) execute function billingsys.capture_invoice();
create trigger capture_counter_sale after insert on public.sales_receipts for each row
 execute function billingsys.capture_invoice();

-- Server supplies identity only after a successful workspace authorization.
create function public.billingsys_delivery(
 op text, actor uuid default null, sku text default 'billing', sale_id uuid default null,
 org_id uuid default null, job_id uuid default null, since_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 job billingsys.delivery;
begin
 if op='sweep' then
   delete from billingsys.delivery where expires<=now();
   -- Never automatically resend an ambiguous SMTP/API attempt.
   update billingsys.delivery set state='review' where state='sending' and touched<now()-interval '15 minutes';
   return '{}'::jsonb;
 elsif op in ('sent','review','retry') then
   update billingsys.delivery set state=case when op='retry' and attempts<4 then 'pending'
     when op='sent' then 'sent' else 'review' end,touched=now()
   where id=job_id and state='sending';
   return '{}'::jsonb;
 elsif op='welcome' and actor is not null then
   insert into billingsys.delivery(recipient,product,org,email,name)
   select u.id,sku,org_id,lower(u.email),left(coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),
      nullif(btrim(u.raw_user_meta_data->>'name'),''),nullif(btrim(w.details->>'first'),''),e.full_name),80)
   from auth.users u
   left join billingsys.workspaces w on w.owner_id=u.id and w.product=sku
   left join public.employee_profiles e on e.id=u.id and e.organization_id=org_id and e.active
   where u.id=actor and u.deleted_at is null and u.email_confirmed_at is not null
     and u.email is not null and u.email not ilike '%@employees.brightgroup.invalid'
     and ((org_id is null and exists(select from billingsys.access_accounts where uid=u.id and enabled and kind='merchant'))
        or e.id is not null)
   on conflict do nothing;
   return '{}'::jsonb;
 elsif op='download' then
   return (select d.invoice from billingsys.delivery d join auth.users u on u.id=d.recipient
     where d.recipient=actor and d.sale=sale_id and d.org is not distinct from org_id and d.expires>now()
       and u.email_confirmed_at is not null and u.deleted_at is null and lower(u.email)=d.email
       and ((d.org is null and exists(select from billingsys.access_accounts where uid=actor and enabled and kind='merchant'))
         or exists(select from public.employee_profiles e where e.id=actor and e.organization_id=d.org and e.active)));
 elsif op='claim' and since_at is not null then
   select d.* into job from billingsys.delivery d
     join auth.users u on u.id=d.recipient and u.deleted_at is null and u.email_confirmed_at is not null and lower(u.email)=d.email
     where d.state='pending' and d.created>=since_at and (d.expires is null or d.expires>now())
       and (d.attempts=0 or d.touched<now()-interval '10 minutes')
       and (actor is null or (d.recipient=actor and d.product=sku and d.sale is not distinct from sale_id and d.org is not distinct from org_id))
       and ((d.org is null and exists(select from billingsys.access_accounts where uid=d.recipient and enabled and kind='merchant'))
         or exists(select from public.employee_profiles e join public.organizations o on o.id=e.organization_id
             where e.id=d.recipient and e.organization_id=d.org and e.active and o.active))
     order by d.created limit 1 for update of d skip locked;
   if not found then return null; end if;
   update billingsys.delivery set state='sending',attempts=attempts+1,touched=now() where id=job.id;
   return jsonb_build_object('id',job.id,'email',job.email,'product',job.product,'name',job.name,'invoice',job.invoice);
 end if;
 return null;
end $$;
revoke all on function public.billingsys_delivery(text,uuid,text,uuid,uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.billingsys_delivery(text,uuid,text,uuid,uuid,uuid,timestamptz) to service_role;
commit;
