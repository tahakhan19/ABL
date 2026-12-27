-- Track whether received plug stock already contains a bullet.
alter table public.stock_transactions
  add column if not exists with_bullet boolean not null default false;

-- Rebuild the balance view so plug stock is kept in separate bullet-status buckets.
create or replace view public.stock_balances with (security_invoker = true) as
  select
    stock_type,
    product_variant_id,
    bullet_batch_id,
    unit,
    sum(quantity_change)::numeric(14,3) as quantity_on_hand,
    with_bullet
  from public.stock_transactions
  group by stock_type, product_variant_id, bullet_batch_id, unit, with_bullet;

drop function if exists public.receive_plug_stock(uuid, integer, integer, uuid, text);
drop function if exists public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean);
create or replace function public.receive_plug_stock(
  p_product_variant_id uuid,
  p_pieces_per_bag integer,
  p_bag_count integer,
  p_vendor_id uuid default null,
  p_notes text default null,
  p_with_bullet boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_receipt_id uuid;
  v_challan_id uuid;
  v_pieces numeric;
  v_challan_number text := 'MR-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 5);
begin
  if not exists (
    select 1 from public.user_profiles
    where id = v_user and active and role in ('owner', 'admin', 'manager', 'operator')
  ) then
    raise exception 'You do not have permission to post inventory';
  end if;
  if p_pieces_per_bag is null or p_pieces_per_bag <= 0 then
    raise exception 'Enter pieces per bag';
  end if;
  if p_bag_count is null or p_bag_count <= 0 then
    raise exception 'Enter a positive number of bags';
  end if;
  if not exists (
    select 1 from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.id = p_product_variant_id and v.active and p.active
  ) then
    raise exception 'Select an active product';
  end if;
  if p_vendor_id is not null and not exists (
    select 1 from public.vendors where id = p_vendor_id and active
  ) then
    raise exception 'Select an active vendor';
  end if;

  v_pieces := p_pieces_per_bag::numeric * p_bag_count::numeric;
  insert into public.challans(challan_number, challan_type, notes, created_by)
  values (v_challan_number, 'material_receipt', p_notes, v_user)
  returning id into v_challan_id;

  insert into public.material_receipts(challan_id, vendor_id, status, notes, posted_at, created_by)
  values (v_challan_id, p_vendor_id, 'posted', p_notes, now(), v_user)
  returning id into v_receipt_id;

  insert into public.material_receipt_lines(
    receipt_id, product_variant_id, pieces_per_bag, plug_bags, pieces_received, notes
  ) values (
    v_receipt_id, p_product_variant_id, p_pieces_per_bag, p_bag_count, v_pieces, p_notes
  );

  insert into public.stock_transactions(
    stock_type, product_variant_id, quantity_change, unit, source_table, source_id, posted_by, with_bullet
  ) values (
    'raw_plug', p_product_variant_id, v_pieces, 'pieces', 'material_receipts', v_receipt_id, v_user, coalesce(p_with_bullet, false)
  );

  return v_receipt_id;
end;
$$;

revoke all on function public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean) from public;
grant execute on function public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';
