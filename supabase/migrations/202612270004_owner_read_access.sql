-- Give the configured ARMMS owner read access to the app's existing data.
-- RLS keeps the same data hidden from other authenticated accounts.
create or replace function public.armms_is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = auth.uid()
      and active = true
      and role = 'owner'
  );
$$;

revoke all on function public.armms_is_owner() from public;
grant execute on function public.armms_is_owner() to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'products', 'colors', 'product_variants', 'suppliers', 'mold_operators',
    'vendors', 'workers', 'challans', 'material_receipts', 'material_receipt_lines',
    'bullet_receipts', 'bullet_batches', 'material_issues', 'material_issue_lines',
    'bullet_issues', 'finished_goods_receipts', 'finished_goods_receipt_lines',
    'rejection_records', 'stock_transactions', 'worker_ledger'
  ] loop
    execute format('drop policy if exists %I on public.%I', 'authenticated read ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'owner read ' || table_name, table_name);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.armms_is_owner())',
      'owner read ' || table_name, table_name
    );
  end loop;
end;
$$;

drop policy if exists "staff read own profile" on public.user_profiles;
drop policy if exists "owner read staff profiles" on public.user_profiles;
create policy "owner read staff profiles" on public.user_profiles
  for select to authenticated
  using (id = auth.uid() or public.armms_is_owner());

grant usage on schema public to authenticated;
grant select on table
  public.products, public.colors, public.product_variants, public.suppliers,
  public.mold_operators, public.vendors, public.workers, public.challans,
  public.material_receipts, public.material_receipt_lines, public.bullet_receipts,
  public.bullet_batches, public.material_issues, public.material_issue_lines,
  public.bullet_issues, public.finished_goods_receipts,
  public.finished_goods_receipt_lines, public.rejection_records,
  public.stock_transactions, public.worker_ledger, public.user_profiles
to authenticated;

-- Make balance and dashboard views obey the caller's RLS policies.
alter view public.stock_balances set (security_invoker = true);
alter view public.worker_balances set (security_invoker = true);
alter view public.dashboard_summary set (security_invoker = true);
grant select on table public.stock_balances, public.worker_balances, public.dashboard_summary to authenticated;

notify pgrst, 'reload schema';
