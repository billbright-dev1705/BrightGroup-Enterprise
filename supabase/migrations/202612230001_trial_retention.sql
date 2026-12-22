begin;
create extension if not exists pg_cron;
-- This job runs as the database owner. It is never callable by app roles.
create function billingsys.clear_unpaid_trials()
returns integer language plpgsql security invoker set search_path='' as $$
declare target record; shop_key text; removed integer:=0;
begin
 for target in
   select a.uid,a.email from billingsys.access_accounts a
    join auth.users u on u.id=a.uid and lower(u.email)=a.email
    where a.kind='merchant' and a.created_at <= now()-interval '408 hours'
      and not exists(select from billingsys.plus_orders po where po.merchant=a.uid and po.status in ('Approved','Pending'))
      and not exists(select from billingsys.subscription_months m where m.actor=a.uid::text and m.status='Paid')
      and not exists(select from public.employee_profiles e where e.id=a.uid)
      and not exists(select from billingsys.operator_allowlist o where o.email=a.email)
    order by a.created_at limit 100 for update of a,u skip locked
 loop
   perform 1 from billingsys.plus_orders where merchant=target.uid for update;
   if exists(select from billingsys.plus_orders where merchant=target.uid and status in ('Approved','Pending'))
      or exists(select from billingsys.subscription_months where actor=target.uid::text and status='Paid')
      or exists(select from public.employee_profiles where id=target.uid)
      or exists(select from billingsys.operator_allowlist where email=target.email)
     then continue; end if;
   shop_key:='user_BGEMAIL'||replace(target.uid::text,'-','');
   delete from billingsys.visits where actor in (target.uid::text,shop_key);
   delete from billingsys.events where owner_id=shop_key;
   delete from billingsys.shops where owner_id=shop_key;
   delete from billingsys.subscription_months where actor=target.uid::text;
   delete from billingsys.plus_orders where merchant=target.uid;
   delete from auth.users where id=target.uid and lower(email)=target.email;
   if not found then raise exception 'Trial identity changed'; end if;
   removed:=removed+1;
 end loop;
 return removed;
end $$;
revoke all on function billingsys.clear_unpaid_trials() from public,anon,authenticated,service_role;
select cron.schedule('brightbilling-unpaid-trials','17 * * * *','select billingsys.clear_unpaid_trials()');
commit;
