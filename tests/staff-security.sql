-- Run after desk-subscription.sql in a disposable Postgres cluster.
reset role;
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
create table auth.mfa_factors(user_id uuid,status text,factor_type text);
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt')::jsonb$$;
create schema billingsys;
create table billingsys.plus_orders(id uuid primary key,status text,reviewer uuid,merchant uuid,utr text);
create unique index plus_reference on billingsys.plus_orders(utr) where status in ('Pending','Approved');
\ir ../supabase/migrations/202612280002_staff_security.sql
update public.employee_profiles set role='employee';
insert into auth.sessions values('00000000-0000-4000-8000-000000000001',auth.uid(),null);
insert into auth.mfa_factors values(auth.uid(),'verified','totp');
select set_config('test.jwt','{"aal":"aal1","session_id":"00000000-0000-4000-8000-000000000001"}',false);
set role authenticated;
select public.ensure(not bgoc_private.desk_allowed());
select public.ensure(not exists(select from public.organizations));
select public.ensure(public.elloling_desk_status(true)->>'state'='unavailable');
select set_config('test.jwt','{"aal":"aal2","session_id":"00000000-0000-4000-8000-000000000001"}',false);
select public.ensure(bgoc_private.desk_allowed());
select public.ensure((select count(*)=1 from public.organizations));
insert into public.tickets(subject,customer,customer_type,phone,category,mode,priority,description,status,billing)
 values('Fixture','Example','Test','0000000000','Test','Test','Test','Test','Open','Unbilled');
update public.tickets set notes='[{"text":"Fixture note"}]';
select public.ensure((select notes='[]'::jsonb from public.tickets));
select public.ensure((select entries->0->>'text'='Fixture note' from public.ticket_internal_notes));
reset role;
update public.employee_profiles set organization_id=(select id from public.organizations where lifetime limit 1);
set role authenticated;
select public.ensure(not exists(select from public.ticket_internal_notes));
select public.ensure(not exists(select from public.tickets));
reset role;
insert into billingsys.plus_orders values(gen_random_uuid(),'Pending',null,auth.uid(),'000000000001');
select set_config('test.uid','',false);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid'),'')::uuid $$;
update billingsys.plus_orders set status='Approved',reviewer=gen_random_uuid();
do $$begin
 insert into billingsys.plus_orders values(gen_random_uuid(),'Pending',null,auth.uid(),'000000000001');
 raise exception 'Duplicate reference accepted';
exception when unique_violation then null;
end$$;
select public.ensure((select count(*)=2 from bgoc_private.claim_audit));
select public.ensure((select actor=reviewer from bgoc_private.claim_audit join billingsys.plus_orders on claim_id=plus_orders.id where state='Approved'));
