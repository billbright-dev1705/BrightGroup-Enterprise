begin;
alter table billingsys.operator_allowlist add constraint sole_platform_owner check (encode(sha256(convert_to(email,'UTF8')),'hex')='7962ed9247210724865351b5b44f6bd6c7984902bd1ca2f372b2531f8558a61e');
create table billingsys.subscription_months(
 actor text not null, period date not null check(extract(day from period)=1),
 status text not null check(status in ('Paid','Unpaid','Unrecorded')),
 amount integer not null check(amount between 0 and 1000000000),
 revision integer not null default 1, updated_at timestamptz not null default now(),
 primary key(actor,period), check((status='Unrecorded')=(amount=0))
);
alter table billingsys.subscription_months enable row level security;
revoke all on billingsys.subscription_months from public,anon,authenticated;
grant select,insert,update on billingsys.subscription_months to service_role;
create view billingsys.companies with (security_invoker=true) as
 select a.uid::text as actor,a.email as label,a.created_at as joined,s.state#>>'{settings,name}' as company,a.enabled
 from billingsys.access_accounts a left join billingsys.shops s on s.owner_id='user_BGEMAIL'||replace(a.uid::text,'-','') where a.kind='merchant'
 union all select owner_id,'Phone shop '||right(owner_id,6),created_at,state#>>'{settings,name}',true from billingsys.shops where owner_id !~ '^user_BGEMAIL[0-9a-f]{32}$';
revoke all on billingsys.companies from public,anon,authenticated;
grant select on billingsys.companies to service_role;
create function public.billingsys_desk(key_hash text, p_actor text default null, p_period date default null, p_status text default null, p_amount integer default null, p_revision integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare current_period date:=date_trunc('month',now() at time zone 'Asia/Kolkata')::date;
begin
 if (public.billingsys_access('session',key_hash)->>'kind') is distinct from 'operator' then return null; end if;
 if p_actor is not null then
  if p_period>current_period or not exists(select from billingsys.companies where actor=p_actor and date_trunc('month',joined at time zone 'Asia/Kolkata')::date<=p_period) then return null; end if;
  if p_revision=0 then
   insert into billingsys.subscription_months(actor,period,status,amount) values(p_actor,p_period,p_status,p_amount) on conflict do nothing;
  else
   update billingsys.subscription_months set amount=p_amount,status=p_status,revision=revision+1,updated_at=now() where actor=p_actor and period=p_period and revision=p_revision;
  end if;
  if not found then return jsonb_build_object('stale',true); end if;
 end if;
 return jsonb_build_object('month',to_char(current_period,'YYYY-MM'),'companies',coalesce((select jsonb_agg(to_jsonb(c)||to_jsonb(v) order by c.joined desc) from billingsys.companies c cross join lateral (select count(*) as logins,max(started) as last_login from billingsys.visits where actor=c.actor) v),'[]'::jsonb),
 'records',coalesce((select jsonb_agg(jsonb_build_object('actor',actor,'month',to_char(period,'YYYY-MM'),'status',status,'amount',amount,'revision',revision)) from billingsys.subscription_months),'[]'::jsonb));
end $$;
revoke all on function public.billingsys_desk(text,text,date,text,integer,integer) from public,anon,authenticated;
grant execute on function public.billingsys_desk(text,text,date,text,integer,integer) to service_role;
notify pgrst,'reload schema';
commit;
