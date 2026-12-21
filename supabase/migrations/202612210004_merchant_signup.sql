-- Called by the billing server only after Supabase verifies the signed-in user.
-- Preserve disabled accounts, test roles and the operator allowlist.
begin;
create or replace function public.billingsys_enroll(account_id uuid, address text, key_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if account_id is null or address is null or address='' or key_hash is null
     or length(key_hash)<>64 or exists (
       select 1 from billingsys.operator_allowlist o where lower(o.email)=lower(address)
     ) then return null; end if;
  insert into billingsys.access_accounts(uid,email,kind)
  values(account_id,lower(address),'merchant') on conflict do nothing;
  return public.billingsys_access('login',key_hash,account_id,lower(address));
end $$;
revoke all on function public.billingsys_enroll(uuid,text,text) from public,anon,authenticated;
grant execute on function public.billingsys_enroll(uuid,text,text) to service_role;
commit;
