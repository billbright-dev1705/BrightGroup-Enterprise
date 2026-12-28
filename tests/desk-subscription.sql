-- Disposable test cluster only.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid());
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
\ir ../supabase/workspace-foundation.sql
\ir ../supabase/migrations/202612280001_desk_subscription.sql
insert into auth.users default values returning id as uid \gset
select set_config('test.uid', :'uid', false);
insert into public.organizations(name,code) values('Fixture','trial') returning id as org \gset
insert into public.employee_profiles(id,organization_id,username,full_name,role)
 values(:'uid',:'org','fixture','Example','admin');
create function public.ensure(ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Unexpected access'; end if; end $$;
set role authenticated;
select public.ensure(public.elloling_desk_status(false)->>'state'='ready');
select public.ensure(not bgoc_private.desk_allowed());
select public.ensure(public.elloling_desk_status(true)->>'state'='trial');
select public.ensure(bgoc_private.desk_allowed());
select public.ensure(not has_table_privilege('public.organizations','UPDATE'));
select public.ensure(not has_function_privilege('anon','public.elloling_desk_status(boolean)','execute'));
insert into public.technicians(name) values('Test');
reset role;
update public.organizations set desk_trial_started_at=now()-interval '168 hours' where id=:'org';
set role authenticated;
select public.ensure(public.elloling_desk_status(true)->>'state'='locked');
select public.ensure(not bgoc_private.desk_allowed());
select public.ensure(not exists(select from public.technicians));
do $$begin
 insert into public.technicians(name) values('Blocked');
 raise exception 'Expired write unexpectedly allowed';
exception when insufficient_privilege then null;
end$$;
reset role;
update public.organizations set desk_paid_until=now()+interval '1 month' where id=:'org';
set role authenticated;
select public.ensure(public.elloling_desk_status(false)->>'state'='paid');
select public.ensure(bgoc_private.desk_allowed());
reset role;
update public.organizations set desk_plan='enterprise',desk_paid_until=now()-interval '1 year' where id=:'org';
set role authenticated;
select public.ensure(public.elloling_desk_status(true)->>'state'='enterprise');
select public.ensure(bgoc_private.desk_allowed());
reset role;
update public.employee_profiles set role='accounts';
set role authenticated;
select public.ensure(public.elloling_desk_status(true)->>'state'='unavailable');
select public.ensure(not bgoc_private.desk_allowed());
