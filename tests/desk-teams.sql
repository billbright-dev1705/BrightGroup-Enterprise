reset role;
alter table auth.users add column email text, add column email_confirmed_at timestamptz;
\ir ../supabase/migrations/202612290001_desk_teams.sql
begin;
insert into auth.users(email,email_confirmed_at) values('owner@example.org',now()),('agent@gmail.com',now()),('other@example.org',now());
insert into auth.sessions select gen_random_uuid(),id,null from auth.users where email is not null;
insert into auth.mfa_factors select id,'verified','totp' from auth.users where email is not null;
create function public.as_fixture(addr text) returns void language plpgsql security definer as $$
declare u uuid; sid uuid;
begin
 select a.id,s.id into strict u,sid from auth.users a join auth.sessions s on s.user_id=a.id where email=addr;
 perform set_config('test.uid',u::text,true);
 perform set_config('test.jwt',jsonb_build_object('aal','aal2','session_id',sid)::text,true);
end $$;
set role authenticated;
select public.as_fixture('owner@example.org');
select public.ensure(public.elloling_desk_join('Example',null)->>'joined'='true');
select public.ensure((select desk_domain='example.org' and desk_only from public.organizations));
select public.ensure(not has_function_privilege('authenticated','public.billingsys_desk_mail(uuid,uuid,text)','EXECUTE'));
do $$begin
 begin insert into public.technicians(name,phone,email,gmail_approved) values('X','1234567890','someone@else.org',true);
 exception when raise_exception then if sqlerrm='Invalid technician or domain' then null;else raise;end if;end;
 begin insert into public.technicians(name,phone,email,gmail_approved) values('Y','1234567890','agent@gmail.com',false);
 exception when raise_exception then if sqlerrm='Invalid technician or domain' then null;else raise;end if;end;
end$$;
select public.ensure(not exists(select from public.technicians));
insert into public.technicians(name,phone,email,gmail_approved) values('Agent','1234567890','agent@gmail.com',true),('Other','1234567891','other@example.org',false);
insert into public.tickets(subject,customer,customer_type,phone,category,mode,priority,description,status,billing,technician)
values('Test one','','IND','1234567890','Test','Remote','P1 – Critical','Test','Assigned','AMC','Agent'),
 ('Test two','Example','IND','','Test','Remote','P4 – Low','Test','Assigned','AMC','Other');
update public.tickets set notes='[{"text":"Assigned"}]';
select public.ensure((select count(*)=2 from public.tickets));
select public.as_fixture('agent@gmail.com');
select public.ensure(public.elloling_desk_join()->>'setup'='true');
select public.ensure(public.elloling_desk_join(null,(public.elloling_desk_join()->'invitations'->0->>'id')::uuid)->>'joined'='true');
select public.ensure((select count(*)=1 and min(subject)='Test one' from public.tickets));
select public.ensure((select count(*)=1 from public.ticket_internal_notes));
select public.ensure((select count(*)=1 from public.technicians));
update public.tickets set status='Resolved',notes='[{"text":"Done"}]';
do $$begin
 begin update public.tickets set technician='Other';
 exception when raise_exception then if sqlerrm<>'Only progress updates allowed' then raise;end if;end;
end$$;
select public.ensure((select status='Resolved' and technician='Agent' from public.tickets));
select public.as_fixture('owner@example.org');
update public.tickets set technician='Other' where technician='Agent';
select public.as_fixture('agent@gmail.com');
select public.ensure(not exists(select from public.tickets));
select public.ensure(not exists(select from public.ticket_internal_notes));
reset role;
select public.ensure((select count(*)=3 from bgoc_private.assignment_mail));
select public.ensure((select public.billingsys_desk_mail(assignment_id,organization_id,'claim')->>'email'='other@example.org' from public.tickets where subject='Test one'));
select public.ensure((select public.billingsys_desk_mail(assignment_id,organization_id,'claim')->>'email' is null from public.tickets where subject='Test one'));
rollback;
