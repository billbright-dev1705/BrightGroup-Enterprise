-- Upgrade the deployed workspace-foundation schema. No seed accounts or retail records.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
create or replace function bgoc_private.org() returns uuid language sql stable security definer set search_path='' as $$
 select p.organization_id from public.employee_profiles p join public.organizations o on o.id=p.organization_id
 where p.id=auth.uid() and p.active and o.active
 and (p.role <> 'admin' or auth.jwt()->>'aal'='aal2')
 and exists(select 1 from auth.sessions s where s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now()))
$$;
create or replace function bgoc_private.desk_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.employee_profiles p join public.organizations o on o.id=p.organization_id
 where p.id=auth.uid() and p.organization_id=bgoc_private.org() and o.plan in ('plus','pro')
 and p.role in ('admin','employee','technician'))
$$;
create table bgoc_private.audit_events(
 id bigint generated always as identity primary key, at timestamptz not null default now(),
 actor uuid, organization_id uuid, action text not null, record_id uuid, before_state text, after_state text);
alter table bgoc_private.audit_events enable row level security;
revoke all on bgoc_private.audit_events from public,anon,authenticated,service_role;
create function bgoc_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare a jsonb:=to_jsonb(old); b jsonb:=to_jsonb(new);
begin
 insert into bgoc_private.audit_events(actor,organization_id,action,record_id,before_state,after_state)
 values(auth.uid(),new.organization_id,tg_table_name||'.'||tg_op,new.id,
 coalesce(a->>'status',a->>'price_paise',a->>'role'),coalesce(b->>'status',b->>'price_paise',b->>'role'));
 return new;
end $$;
create trigger ticket_log after insert or update on public.tickets for each row execute function bgoc_private.audit_change();
create trigger employee_log after insert or update on public.employee_profiles for each row execute function bgoc_private.audit_change();
create trigger tech_log after insert on public.technicians for each row execute function bgoc_private.audit_change();

-- Store contact information separately. The public row contains only a masked number.
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'bgoc_ticket_contacts_v1') is not null as provisioned;
create table bgoc_private.ticket_contacts(ticket_id uuid primary key, encrypted bytea not null);
alter table bgoc_private.ticket_contacts enable row level security;
revoke all on bgoc_private.ticket_contacts from public,anon,authenticated,service_role;
create function bgoc_private.mask_ticket() returns trigger language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if new.organization_id is distinct from bgoc_private.org() or not bgoc_private.desk_allowed() or
 new.phone !~ '^[0-9]{10}$' or length(new.email)>254 or length(new.description)>3000 or length(new.customer)>120 or length(new.subject)>180 then
 raise exception 'Invalid request'; end if;
 select decrypted_secret into strict k from vault.decrypted_secrets where name='bgoc_ticket_contacts_v1';
 insert into bgoc_private.ticket_contacts values(new.id,extensions.pgp_sym_encrypt(
 jsonb_build_object('phone',new.phone,'email',new.email)::text,k,'cipher-algo=aes256'));
 new.phone:='******'||right(new.phone,4); new.email:=''; return new;
end $$;
create trigger protect_contacts before insert on public.tickets for each row execute function bgoc_private.mask_ticket();
alter table public.tickets add constraint service_notes check(jsonb_typeof(notes)='array' and jsonb_array_length(notes)<=300 and octet_length(notes::text)<=150000);
revoke insert on public.tickets,public.technicians from authenticated;
grant insert(subject,customer,customer_type,phone,email,category,mode,priority,technician,billing,description,status,notes) on public.tickets to authenticated;
grant insert(name) on public.technicians to authenticated;

-- Six calendar months per reconciled bank reference. Only the database operator can confirm.
create table bgoc_private.access_payments(
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations,
 bank_ref text unique not null check(bank_ref ~ '^[A-Z0-9]{8,40}$'), amount_paise bigint not null check(amount_paise>0),
 status text not null default 'verified' check(status in ('verified','refunded')),
 verified_by text not null, verified_at timestamptz not null default now(), expires_at timestamptz not null, deleted_at timestamptz);
alter table bgoc_private.access_payments enable row level security;
revoke all on bgoc_private.access_payments from public,anon,authenticated,service_role;
create trigger access_log after insert or update on bgoc_private.access_payments for each row execute function bgoc_private.audit_change();
create function bgoc_private.confirm_icici_payment(org_id uuid, reference text, paid_paise bigint, reviewer text)
 returns timestamptz language plpgsql security invoker set search_path='' as $$
declare until_at timestamptz;
begin
 if length(trim(reviewer))<2 then raise exception 'Reviewer required'; end if;
 perform 1 from public.organizations where id=org_id and active for update;
 if not found then raise exception 'Invalid organization'; end if;
 select greatest(now(),max(expires_at))+interval '6 months' into until_at from bgoc_private.access_payments
 where organization_id=org_id and status='verified' and deleted_at is null;
 insert into bgoc_private.access_payments(organization_id,bank_ref,amount_paise,verified_by,expires_at)
 values(org_id,upper(trim(reference)),paid_paise,reviewer,until_at);
 return until_at;
end $$;
create function bgoc_private.billing_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.employee_profiles p join public.organizations o on p.organization_id=o.id
 where p.id=auth.uid() and p.role in ('admin','accounts','employee') and o.id=bgoc_private.org()
 and (o.lifetime or exists(select 1 from bgoc_private.access_payments a where a.organization_id=o.id
 and a.deleted_at is null and a.status='verified' and a.expires_at>now())))
$$;
create table public.retail_items(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null default bgoc_private.org() references public.organizations,
 sku text not null check(sku ~ '^[A-Z0-9_-]{1,48}$'),name text not null check(length(trim(name)) between 1 and 100),
 price_paise integer not null check(price_paise between 1 and 100000000),stock integer not null check(stock between 0 and 1000000),
 unique(organization_id,sku));
create table public.sales_receipts(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null default bgoc_private.org() references public.organizations,
 cashier uuid not null default auth.uid(), request_id uuid not null, created_at timestamptz not null default now(),
 number bigint generated always as identity, lines jsonb not null, total_paise bigint not null, payment_method text not null check(payment_method in ('Cash','UPI','Card')),
 deleted_at timestamptz, unique(organization_id,request_id));
alter table public.retail_items enable row level security;
alter table public.sales_receipts enable row level security;
revoke all on public.sales_receipts,public.retail_items from public,anon,authenticated;
grant select on public.retail_items,public.sales_receipts to authenticated;
grant insert(sku,name,price_paise,stock),update(name,price_paise,stock) on public.retail_items to authenticated;
grant insert(request_id,lines,payment_method) on public.sales_receipts to authenticated;
create policy catalog_read on public.retail_items for select to authenticated using(organization_id=(select bgoc_private.org()) and (select bgoc_private.billing_allowed()));
create policy catalog_add on public.retail_items for insert to authenticated with check(organization_id=(select bgoc_private.org()) and (select bgoc_private.admin()) and (select bgoc_private.billing_allowed()));
create policy catalog_edit on public.retail_items for update to authenticated using(organization_id=(select bgoc_private.org()) and (select bgoc_private.admin()) and (select bgoc_private.billing_allowed())) with check(organization_id=(select bgoc_private.org()) and (select bgoc_private.admin()) and (select bgoc_private.billing_allowed()));
create policy receipt_read on public.sales_receipts for select to authenticated using(organization_id=(select bgoc_private.org()) and (select bgoc_private.billing_allowed()) and deleted_at is null and (cashier=(select auth.uid()) or (select bgoc_private.admin())));
create policy receipt_insert on public.sales_receipts for insert to authenticated with check(organization_id=(select bgoc_private.org()) and (select bgoc_private.billing_allowed()) and cashier=(select auth.uid()));
create function bgoc_private.price_sale() returns trigger language plpgsql security definer set search_path='' as $$
declare item public.retail_items; line jsonb; quantity int; output jsonb:='[]'; sum_paise bigint:=0;
begin
 if not bgoc_private.billing_allowed() or new.organization_id is distinct from bgoc_private.org() or
 jsonb_typeof(new.lines)<>'array' or jsonb_array_length(new.lines) not between 1 and 100 then raise exception 'Invalid sale'; end if;
 for line in select value from jsonb_array_elements(new.lines) order by value->>'id' loop
  quantity:=(line->>'qty')::int;
  if quantity is null or quantity not between 1 and 9999 then raise exception 'Invalid quantity'; end if;
  update public.retail_items set stock=stock-quantity where id=(line->>'id')::uuid and organization_id=new.organization_id
   and price_paise=(line->>'price_paise')::int and stock>=quantity returning * into item;
  if not found then raise exception 'Check price and stock'; end if;
  sum_paise:=sum_paise+item.price_paise::bigint*quantity;
  output:=output||jsonb_build_array(jsonb_build_object('id',item.id,'sku',item.sku,'name',item.name,'qty',quantity,'price_paise',item.price_paise));
 end loop;
 new.lines:=output; new.total_paise:=sum_paise; return new;
end $$;
create trigger price_sale before insert on public.sales_receipts for each row execute function bgoc_private.price_sale();
create trigger receipt_log after insert or update on public.sales_receipts for each row execute function bgoc_private.audit_change();
create trigger item_log after insert or update of price_paise,stock on public.retail_items for each row execute function bgoc_private.audit_change();
revoke execute on function bgoc_private.audit_change(),bgoc_private.mask_ticket(),bgoc_private.price_sale(),bgoc_private.billing_allowed(),bgoc_private.confirm_icici_payment(uuid,text,bigint,text) from public,anon,authenticated,service_role;
grant execute on function bgoc_private.org(),bgoc_private.admin(),bgoc_private.desk_allowed(),bgoc_private.billing_allowed() to authenticated;
notify pgrst,'reload schema';