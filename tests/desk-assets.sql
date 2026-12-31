reset role;
\ir ../supabase/migrations/202612310002_desk_assets.sql
\ir ../supabase/migrations/202612310003_desk_brand.sql
begin;
insert into auth.users(email,email_confirmed_at) values('owner@example.org',now()),('agent@gmail.com',now()),('other@example.org',now());
insert into auth.sessions select gen_random_uuid(),id,null from auth.users where email is not null;
create function public.as_fixture(addr text) returns void language plpgsql security definer as $$
declare u uuid; sid uuid;
begin
 select a.id,s.id into strict u,sid from auth.users a join auth.sessions s on s.user_id=a.id where email=addr;
 perform set_config('test.uid',u::text,true);
 perform set_config('test.jwt',jsonb_build_object('aal','aal1','amr','[{"method":"password"}]'::jsonb,'session_id',sid)::text,true);
end $$;
set role authenticated;
select public.as_fixture('owner@example.org');
select public.ensure(public.elloling_desk_policy());
select public.ensure(public.elloling_desk_entry('Synthetic',null,null,null)->>'joined'='true');
select public.ensure(not has_function_privilege('authenticated','public.elloling_desk_join(text,uuid)','EXECUTE'));
select public.ensure(not has_column_privilege('authenticated','public.technicians','name','INSERT'));
select public.ensure(public.elloling_desk_invite('Agent','agent@gmail.com','1234567890',true,'Fixture!notReal123'));
select public.ensure(public.elloling_desk_invite('Other','other@example.org','1234567891',false,'Fixture!notReal456'));
insert into public.tickets(subject,customer,customer_type,phone,category,mode,priority,description,status,billing,technician)
values('Test one','','IND','1234567890','Test','Remote','P1 – Critical','Test','Assigned','AMC','Agent'),
 ('Test two','Example','IND','','Test','Remote','P4 – Low','Test','Assigned','AMC','Other');
select public.ensure(not has_table_privilege('anon','public.desk_assets','select'));
select public.ensure(not has_column_privilege('authenticated','public.desk_assets','organization_id','insert'));
insert into public.desk_assets(tag,name,kind,state) values('IT-001','Router','Network','In use'),('IT-002','Laser','Printer','In repair');
update public.tickets set asset_id=(select id from public.desk_assets where tag='IT-001') where subject='Test one';
update public.desk_assets set state='In repair' where revision=1 and tag='IT-001';
update public.desk_assets set state='Retired' where revision=1 and tag='IT-001';
select public.ensure((select revision=2 and state='In repair' from public.desk_assets where tag='IT-001'));
select set_config('test.asset',(select id::text from public.desk_assets where tag='IT-001'),true);
select public.as_fixture('agent@gmail.com');
select public.ensure(public.elloling_desk_entry(null,(public.elloling_desk_entry(null,null,null,null)->'invitations'->0->>'id')::uuid,'wrong',null)->>'invalid'='true');
select public.ensure(public.elloling_desk_entry(null,(public.elloling_desk_entry(null,null,null,null)->'invitations'->0->>'id')::uuid,'Fixture!notReal123',null)->>'joined'='true');
select public.ensure((select count(*)=1 and min(subject)='Test one' from public.tickets));
select public.ensure((select count(*)=1 and min(tag)='IT-001' from public.desk_assets));
update public.desk_assets set state='Retired';
select public.ensure((select state='In repair' from public.desk_assets));
select public.as_fixture('owner@example.org');
update public.tickets set technician='Other' where subject='Test one';
select public.as_fixture('agent@gmail.com');
select public.ensure(not exists(select from public.desk_assets));
reset role;
insert into auth.users(email,email_confirmed_at) values('second@sample.org',now());
insert into auth.sessions select gen_random_uuid(),id,null from auth.users where email='second@sample.org';
set role authenticated;
select public.as_fixture('second@sample.org');
select public.ensure(public.elloling_desk_entry('Separate',null,null,null)->>'joined'='true');
select public.ensure(not exists(select from public.desk_assets));
select public.ensure(not has_table_privilege('anon','public.desk_brand','select'));
select public.ensure(not has_column_privilege('authenticated','public.desk_brand','organization_id','insert'));
do $$begin
 begin
  insert into public.desk_brand(company) values('Trial');
  raise exception 'trial wrote branding';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.organizations set desk_plan='enterprise' where name='Synthetic';
update public.organizations set desk_paid_until=now()+interval '1 day' where name='Separate';
set role authenticated;
select public.as_fixture('owner@example.org');
insert into public.desk_brand(company) values('First team');
select public.as_fixture('agent@gmail.com');
update public.desk_brand set company='Forbidden';
select public.ensure((select company='First team' from public.desk_brand));
select public.as_fixture('second@sample.org');
select public.ensure(not exists(select from public.desk_brand));
insert into public.desk_brand(company) values('Second team');
update public.desk_brand set company='Second updated';
select public.ensure((select company='Second updated' from public.desk_brand));
insert into public.desk_assets(tag,name,kind,state) values('IT-001','Second company','Other','In stock');
do $$begin
 begin
  insert into public.tickets(subject,customer,customer_type,phone,category,mode,priority,description,status,billing,asset_id)
    values('Example','Company','IND','','Test','Remote','P4 – Low','Test','Ticket Created','AMC',current_setting('test.asset')::uuid);
  raise exception 'Unexpected link';
 exception when raise_exception then if sqlerrm<>'Asset unavailable' then raise;end if;end;
end$$;
reset role;
rollback;
