-- Allow catalog managers to permanently remove a product only when it has no recorded activity.
create or replace function public.delete_product(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.user_profiles
    where id = auth.uid()
      and active = true
      and role in ('owner', 'admin', 'manager')
  ) then
    raise exception 'You do not have permission to delete products';
  end if;

  if not exists (select 1 from public.products where id = p_product_id and active = true) then
    raise exception 'Product not found';
  end if;

  if exists (select 1 from public.bullet_batches where product_id = p_product_id)
    or exists (
      select 1 from public.product_variants v
      where v.product_id = p_product_id and (
        exists (select 1 from public.material_receipt_lines l where l.product_variant_id = v.id)
        or exists (select 1 from public.material_issue_lines l where l.product_variant_id = v.id)
        or exists (select 1 from public.finished_goods_receipt_lines l where l.product_variant_id = v.id)
        or exists (select 1 from public.rejection_records r where r.product_variant_id = v.id)
        or exists (select 1 from public.stock_transactions s where s.product_variant_id = v.id)
        or exists (select 1 from public.worker_ledger w where w.product_variant_id = v.id)
      )
    ) then
    raise exception 'This product has inventory or transaction history and cannot be permanently deleted';
  end if;

  delete from public.product_variants where product_id = p_product_id;
  delete from public.products where id = p_product_id and active = true;
end;
$$;

revoke all on function public.delete_product(uuid) from public;
grant execute on function public.delete_product(uuid) to authenticated;
notify pgrst, 'reload schema';
