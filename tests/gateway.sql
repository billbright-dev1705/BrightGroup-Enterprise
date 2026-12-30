-- Disposable PostgreSQL database only. Extend the small staff-security fixtures.
reset role;
alter table billingsys.access_accounts add column created_at timestamptz default now();
alter table billingsys.plus_orders add column valid_until timestamptz, add column months int,
 add column amount int,add column reviewed timestamptz,add column submitted timestamptz,add column created timestamptz;
create table billingsys.collection_account(dummy text);
create function public.billingsys_access(text,text) returns jsonb language sql as $$
 select jsonb_build_object('kind','merchant','uid',$2)
$$;
\ir ../supabase/migrations/202612300001_razorpay.sql
begin;
select public.ensure(not has_function_privilege('authenticated','public.billingsys_capture(uuid,text,text,text,int)','execute'));
select public.ensure(not has_function_privilege('anon','public.billingsys_reserve(text,uuid,uuid)','execute'));
select public.ensure(not has_table_privilege('authenticated','billingsys.gateway','select'));
select gen_random_uuid() as merchant,gen_random_uuid() as stranger \gset
insert into billingsys.access_accounts(uid,kind,enabled) values (:'merchant','merchant',true);
select public.ensure(public.billingsys_reserve('billing',:'merchant',:'stranger') is null);
select public.ensure(public.billingsys_plan(:'merchant','approve') is null);
select public.billingsys_reserve('billing',:'merchant',:'merchant')->>'reference' as bill \gset
select public.ensure(public.billingsys_attach(:'bill','plink_bill','https://rzp.io/rzp/bill'));
select public.ensure(public.billingsys_reserve('billing',:'merchant',:'merchant')->>'reference'=:'bill');
select public.ensure(not public.billingsys_capture(:'bill','plink_bill','order_a','pay_a',49900));
select public.ensure(not public.billingsys_capture(:'bill','plink_other','order_a','pay_a',39900));
select public.ensure(public.billingsys_capture(:'bill','plink_bill','order_a','pay_a',39900));
select public.ensure(public.billingsys_capture(:'bill','plink_bill','order_a','pay_a',39900));
select public.ensure((public.billingsys_plan(:'merchant','plan')->>'until')::timestamptz between now()+interval '35 days' and now()+interval '38 days');
select id as staff,organization_id as company from public.employee_profiles limit 1 \gset
update public.employee_profiles set role='admin',active=true where id=:'staff';
update public.organizations set active=true,desk_plan='enterprise' where id=:'company';
select public.ensure(public.billingsys_reserve('desk',:'staff',:'company') is null);
update public.organizations set desk_plan='subscription',desk_trial_started_at=now()-interval '8 days',desk_paid_until=null where id=:'company';
select public.ensure(public.billingsys_reserve('desk',:'stranger',:'company') is null);
select public.billingsys_reserve('desk',:'staff',:'company')->>'reference' as desk \gset
select public.ensure(public.billingsys_attach(:'desk','plink_desk','https://rzp.io/rzp/desk'));
select public.ensure(not public.billingsys_capture(:'desk','plink_desk','order_a','pay_a',49900));
select public.ensure((select desk_paid_until is null from public.organizations where id=:'company'));
select public.ensure(public.billingsys_capture(:'desk','plink_desk','order_b','pay_b',49900));
select public.ensure((select desk_paid_until>now() from public.organizations where id=:'company'));
rollback;
