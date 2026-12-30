reset role;
\ir ../supabase/migrations/202612310001_desk_workspace.sql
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
update public.tickets set subject='Edited',desk_details='{"watch":true}' where subject='Test one' and revision=1;
select public.ensure((select revision=2 from public.tickets where subject='Edited'));
select public.as_fixture('agent@gmail.com');
select public.ensure(public.elloling_desk_entry(null,(public.elloling_desk_entry(null,null,null,null)->'invitations'->0->>'id')::uuid,'wrong',null)->>'invalid'='true');
select public.ensure(public.elloling_desk_entry(null,(public.elloling_desk_entry(null,null,null,null)->'invitations'->0->>'id')::uuid,'Fixture!notReal123',null)->>'joined'='true');
select public.ensure((select count(*)=1 and min(subject)='Edited' from public.tickets));
update public.tickets set status='Resolved',notes='[{"text":"Done"}]';
do $$begin
 begin update public.tickets set subject='Other';
 exception when raise_exception then if sqlerrm<>'Only progress updates allowed' then raise;end if;end;
end$$;
select public.ensure((select status='Resolved' and technician='Agent' from public.tickets));
select public.as_fixture('owner@example.org');
select public.ensure(public.elloling_change_factor(true));
select public.ensure(not public.elloling_desk_policy());
select public.ensure(not exists(select from public.tickets));
reset role;
select public.ensure((select count(*)=1 from bgoc_private.invite_password));
select public.ensure((select attempts=0 and expires=now()+interval '48 hours' from bgoc_private.invite_password));
set role authenticated;
select public.as_fixture('other@example.org');
do $check$declare i uuid:=(public.elloling_desk_entry(null,null,null,null)->'invitations'->0->>'id')::uuid;
begin
 for j in 1..5 loop perform public.ensure(public.elloling_desk_entry(null,i,'wrong',null)->>'invalid'='true'); end loop;
 perform public.ensure(public.elloling_desk_entry(null,i,'Fixture!notReal456',null)->>'invalid'='true');
end$check$;
reset role;
select public.ensure((select attempts=5 from bgoc_private.invite_password));
rollback;
