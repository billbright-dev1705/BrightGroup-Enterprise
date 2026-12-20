alter table public.sales_receipts add column whatsapp_opt_in boolean not null default false;
grant insert(whatsapp_opt_in) on public.sales_receipts to authenticated;
notify pgrst,'reload schema';