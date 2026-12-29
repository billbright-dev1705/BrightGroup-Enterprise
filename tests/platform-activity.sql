-- Disposable synthetic cluster only.
reset role;
begin;
create table billingsys.visits(session_key text,actor text,expires timestamptz,closed boolean);
create table billingsys.access_accounts(uid uuid,email text,kind text,enabled boolean);
create table billingsys.operator_allowlist(email text);
create table billingsys.shops(owner_id text,state jsonb);
create table billingsys.companies(actor text);
alter table billingsys.visits enable row level security;
alter table billingsys.access_accounts enable row level security;
alter table billingsys.operator_allowlist enable row level security;
alter table billingsys.shops enable row level security;
alter table billingsys.companies enable row level security;
commit;
\ir ../supabase/migrations/202612290002_platform_activity.sql
begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-9000-000000000098','report@example.invalid',now());
insert into auth.sessions(id,user_id,not_after) values('00000000-0000-4000-9000-000000000099','00000000-0000-4000-9000-000000000098',null);
insert into billingsys.operator_allowlist values('report@example.invalid');
insert into billingsys.access_accounts values('00000000-0000-4000-9000-000000000098','report@example.invalid','operator',true);
insert into billingsys.visits values('fixture','00000000-0000-4000-9000-000000000098',now()+interval '5 minutes',false);
insert into billingsys.companies values('00000000-0000-4000-9000-000000000001');
insert into billingsys.shops values('user_BGEMAIL00000000000040009000000000000001','{"products":[{"name":"private"},{"archived":true}],"stores":[{"state":{"products":[{}]}}]}');
select public.ensure(not has_function_privilege('anon','public.billingsys_activity(text,uuid)','execute'));
select public.ensure(not has_function_privilege('authenticated','bgoc_private.platform_activity(text,uuid)','execute'));
grant usage on schema bgoc_private to service_role;
set role service_role;
select public.ensure(public.billingsys_activity('wrong','00000000-0000-4000-9000-000000000099') is null);
select public.ensure(public.billingsys_activity('fixture',gen_random_uuid()) is null);
select public.ensure(r#>>'{catalog,0,products}'='3' and r#>>'{catalog,0,archived}'='1' and r::text not like '%private%'
 and exists(select from jsonb_array_elements(r->'teams') a where a->>'tickets'='1'))
 from (select public.billingsys_activity('fixture','00000000-0000-4000-9000-000000000099') r) result;
reset role;
update billingsys.access_accounts set kind='merchant';
select public.ensure(public.billingsys_activity('fixture','00000000-0000-4000-9000-000000000099') is null);
rollback;
