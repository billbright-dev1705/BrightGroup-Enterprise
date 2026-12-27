-- Only run inside a fresh temporary PostgreSQL cluster. No live data or credentials.
create schema auth;
create schema billingsys;
create role anon;
create role authenticated;
create role service_role;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
create table billingsys.access_accounts(uid uuid primary key,email text,kind text,enabled boolean,created_at timestamptz);
create table billingsys.plus_orders(merchant uuid,status text,months int,amount int,valid_until timestamptz);
create index plus_active on billingsys.plus_orders(merchant);
create function public.billingsys_plan(text,text,uuid,int,text,int) returns int language sql as 'select 1';
create function public.billingsys_access(text,text) returns jsonb language sql as $$
 select jsonb_build_object('uid',uid,'kind',kind) from billingsys.access_accounts
 where $1='session' and uid::text=$2 and enabled
$$;

\ir ../supabase/migrations/202612250001_desk.sql
do $$
declare
 admin_id uuid:=gen_random_uuid();
 other_id uuid:=gen_random_uuid();
 agent_id uuid:=gen_random_uuid();
 key_a uuid;
 mid uuid;
 ticket_id bigint;
 result jsonb;
begin
 insert into auth.users select id,id::text||'@example.invalid',now(),null from unnest(array[admin_id,other_id,agent_id]) id;
 insert into billingsys.access_accounts select id,email,'merchant',true,now() from auth.users;
 insert into billingsys.product_trials(uid,product) values(admin_id,'desk'),(other_id,'desk');
 if has_table_privilege('authenticated','billingsys.desk_staff','select')
    or has_function_privilege('anon','public.billingsys_support(text,text,jsonb)','execute')
    or has_function_privilege('authenticated','public.billingsys_support(text,text,jsonb)','execute') then raise exception 'Public grant'; end if;
 perform public.billingsys_support(admin_id::text,'desk','{"op":"profile","details":{"company":"A","phone":"private"}}');
 perform public.billingsys_support(other_id::text,'desk','{"op":"profile","details":{"company":"B"}}');
 select public_id into strict key_a from billingsys.workspaces w where w.owner_id=admin_id;
 result:=public.billingsys_support(admin_id::text,'desk',jsonb_build_object('op','add-staff','name','Ravi','email',agent_id::text||'@example.invalid'));
 mid:=(result->>'membership')::uuid;
 if mid is null then raise exception 'Staff creation failed'; end if;
 if public.billingsys_support(other_id::text,'desk',jsonb_build_object('op','remove-staff','id',mid)) is not null then raise exception 'Cross-tenant removal'; end if;
 if public.billingsys_support(agent_id::text,'desk',jsonb_build_object('op','load','workspace',key_a)) is not null then raise exception 'Pending invite allowed'; end if;
 if public.billingsys_support(other_id::text,'desk',jsonb_build_object('op','accept','workspace',key_a,'invitation',mid)) is not null then raise exception 'Wrong recipient'; end if;
 if jsonb_array_length(public.billingsys_support(agent_id::text,'desk','{"op":"teams"}')->'teams') is distinct from 1 then raise exception 'Missing invitation'; end if;
 if public.billingsys_support(agent_id::text,'desk',jsonb_build_object('op','accept','workspace',key_a,'invitation',mid)) is null then raise exception 'Join failed'; end if;
 if public.billingsys_support(agent_id::text,'desk',jsonb_build_object('op','remove-staff','workspace',key_a,'id',mid)) is not null then raise exception 'Agent cannot manage staff'; end if;
 result:=public.billingsys_support(agent_id::text,'desk',jsonb_build_object('op','create','workspace',key_a,'details','{}'::jsonb));
 ticket_id:=(result->>'saved')::bigint;
 if ticket_id is null or result->>'manager' is distinct from 'false' or result#>>'{workspace,details,phone}' is not null or result#>>'{staff,0,email}' is not null then raise exception 'Invalid agent scope'; end if;
 if jsonb_array_length(public.billingsys_support(other_id::text,'desk','{"op":"load"}')->'tickets')<>0 then raise exception 'Ticket isolation'; end if;
 if public.billingsys_support(admin_id::text,'desk',jsonb_build_object('op','remove-staff','id',mid)) is null then raise exception 'Removal failed'; end if;
 if public.billingsys_support(agent_id::text,'desk',jsonb_build_object('op','edit','workspace',key_a,'id',ticket_id,'revision',1,'details','{}'::jsonb)) is not null then raise exception 'Revoked session edited ticket'; end if;
 if jsonb_array_length(public.billingsys_support(admin_id::text,'desk','{"op":"load"}')->'tickets') is distinct from 1 or not exists(select from auth.users where id=agent_id) then raise exception 'History or account lost'; end if;
end $$;

-- Simulate the existing staff directory and signed-in claims with isolated fixtures.
create schema bgoc_private;
create table public.employee_profiles(id uuid primary key,organization_id uuid,active boolean,role text);
create function auth.uid() returns uuid language sql as $$select current_setting('test.caller')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('test.assurance'))$$;
create function bgoc_private.org() returns uuid language sql as $$select organization_id from public.employee_profiles where id=auth.uid() and active$$;
create function bgoc_private.admin() returns boolean language sql as $$select role='admin' from public.employee_profiles where id=auth.uid() and active$$;
\ir ../supabase/migrations/202612260001_staff_access.sql
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 d uuid:=gen_random_uuid(); org uuid:=gen_random_uuid();
begin
 insert into public.employee_profiles values(a,org,true,'admin'),(b,org,true,'technician'),
   (c,org,true,'admin'),(d,gen_random_uuid(),true,'employee');
 perform set_config('test.caller',a::text,true);
 perform set_config('test.assurance','aal1',true);
 if public.revoke_workspace_staff(b) then raise exception 'Missing MFA'; end if;
 perform set_config('test.assurance','aal2',true);
 if public.revoke_workspace_staff(a) or public.revoke_workspace_staff(c) or public.revoke_workspace_staff(d) then raise exception 'Protected staff changed'; end if;
 if not public.revoke_workspace_staff(b) then raise exception 'Staff removal failed'; end if;
 if (select active from public.employee_profiles where id=b) then raise exception 'Staff still active'; end if;
 if public.revoke_workspace_staff(b) then raise exception 'Unexpected second revocation'; end if;
end $$;

-- Delivery fixtures have no real addresses or credentials.
alter table auth.users add column raw_user_meta_data jsonb;
alter table public.employee_profiles add column full_name text;
create table public.organizations(id uuid primary key,name text,active boolean);
create table billingsys.events(owner_id text,request_id uuid,command text,receipt jsonb,created_at timestamptz);
create table public.sales_receipts(cashier uuid,organization_id uuid,request_id uuid,number bigint,
 created_at timestamptz,lines jsonb,total_paise bigint);
\ir ../supabase/migrations/202612260002_elloling_delivery.sql
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); org uuid:=gen_random_uuid();
 sid uuid:=gen_random_uuid(); s2 uuid:=gen_random_uuid(); bill jsonb; job jsonb;
begin
 if has_table_privilege('authenticated','billingsys.delivery','select') or
   has_function_privilege('anon','public.billingsys_delivery(text,uuid,text,uuid,uuid,uuid,timestamptz)','execute') then
   raise exception 'delivery privileges'; end if;
 insert into auth.users values(a,'a@example.invalid',now(),null,'{"full_name":"Test"}'),(b,'b@example.invalid',null,null,null);
 insert into billingsys.access_accounts select id,email,'merchant',true,now() from auth.users where id in (a,b);
 perform public.billingsys_delivery('welcome',a,'desk');
 perform public.billingsys_delivery('welcome',a,'desk');
 perform public.billingsys_delivery('welcome',b,'desk');
 perform public.billingsys_delivery('welcome',a,'billing');
 if (select count(*) from billingsys.delivery)<>2 then raise exception 'Welcome deduplication or verification'; end if;
 job:=public.billingsys_delivery('claim',a,'desk',since_at=>now()-interval '1 hour');
 if job->>'name' is distinct from 'Test' or public.billingsys_delivery('claim',a,'desk',since_at=>now()-interval '1 hour') is not null
 then raise exception 'Welcome claim'; end if;
 perform public.billingsys_delivery('sent',job_id=>(job->>'id')::uuid);
 insert into billingsys.events values('user_BGEMAIL'||replace(a::text,'-',''),sid,'sale',
  '{"number":"B1","shop":{"name":"Shop"},"lines":[{"name":"Item","qty":1,"price":300,"profit":40}],"total":300,"subtotal":300,"issued":"secret","note":"private"}',now());
 bill:=public.billingsys_delivery('download',a,'billing',sid);
 if bill->>'number' is distinct from 'B1' or bill::text ~ 'profit|secret|private' or
   public.billingsys_delivery('download',b,'billing',sid) is not null then raise exception 'Private invoice'; end if;
 if (select expires-created from billingsys.delivery where sale=sid)<>interval '1080 hours' then raise exception 'Expiry'; end if;
 if public.billingsys_delivery('claim',a,'billing',sid,since_at=>now()+interval '1 day') is not null then raise exception 'Backfill'; end if;
 insert into public.organizations values(org,'Staff shop',true);
 update auth.users set email_confirmed_at=now() where id=b;
 if public.billingsys_delivery('download',b,'billing',sid) is not null then raise exception 'Other merchant'; end if;
 insert into public.employee_profiles values(b,org,true,'accounts','Cashier');
 insert into public.sales_receipts values(b,org,s2,7,now(),'[{"name":"Item","qty":2,"price_paise":50}]',100);
 if public.billingsys_delivery('download',b,'billing',s2,org)#>>'{lines,0,price}' is distinct from '50'
    or public.billingsys_delivery('download',b,'billing',s2) is not null then raise exception 'Staff invoice scope'; end if;
 update public.employee_profiles set active=false where id=b;
 if public.billingsys_delivery('download',b,'billing',s2,org) is not null then raise exception 'Revoked employee'; end if;
 update billingsys.delivery set expires=now() where sale=sid;
 if public.billingsys_delivery('download',a,'billing',sid) is not null then raise exception 'Expired copy'; end if;
 perform public.billingsys_delivery('sweep');
 if exists(select from billingsys.delivery where sale=sid) or not exists(select from billingsys.events where request_id=sid)
 then raise exception 'Cleanup scope'; end if;
end $$;
