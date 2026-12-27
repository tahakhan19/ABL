-- Outsourcing ledger for plug and bullet issues with multiple partial returns.
-- Keep this migration self-contained for inventory reads and the bullet-status balance.
alter table public.stock_transactions
  add column if not exists with_bullet boolean not null default false;

create or replace view public.stock_balances with (security_invoker = true) as
  select stock_type, product_variant_id, bullet_batch_id, unit,
         sum(quantity_change)::numeric(14,3) as quantity_on_hand, with_bullet
  from public.stock_transactions
  group by stock_type, product_variant_id, bullet_batch_id, unit, with_bullet;

create or replace function public.armms_is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and active = true and role = 'owner'
  );
$$;
revoke all on function public.armms_is_owner() from public;
grant execute on function public.armms_is_owner() to authenticated;

drop function if exists public.receive_plug_stock(uuid, integer, integer, uuid, text);
drop function if exists public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean);
create function public.receive_plug_stock(
  p_product_variant_id uuid,
  p_pieces_per_bag integer,
  p_bag_count integer,
  p_vendor_id uuid default null,
  p_notes text default null,
  p_with_bullet boolean default false
)
returns uuid language plpgsql security definer set search_path = public as $receive_plug_stock$
declare
  v_user uuid := auth.uid();
  v_receipt_id uuid;
  v_challan_id uuid;
  v_pieces numeric;
  v_challan_number text := 'MR-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 5);
begin
  if not public.armms_is_owner() then raise exception 'Only the owner can post inventory'; end if;
  if p_pieces_per_bag is null or p_pieces_per_bag <= 0 then raise exception 'Enter pieces per bag'; end if;
  if p_bag_count is null or p_bag_count <= 0 then raise exception 'Enter a positive number of bags'; end if;
  if not exists (
    select 1 from public.product_variants v join public.products p on p.id = v.product_id
    where v.id = p_product_variant_id and v.active and p.active
  ) then raise exception 'Select an active product'; end if;
  if p_vendor_id is not null and not exists (select 1 from public.vendors where id = p_vendor_id and active) then
    raise exception 'Select an active vendor';
  end if;
  v_pieces := p_pieces_per_bag::numeric * p_bag_count::numeric;
  insert into public.challans(challan_number, challan_type, notes, created_by)
  values (v_challan_number, 'material_receipt', p_notes, v_user) returning id into v_challan_id;
  insert into public.material_receipts(challan_id, vendor_id, status, notes, posted_at, created_by)
  values (v_challan_id, p_vendor_id, 'posted', p_notes, now(), v_user) returning id into v_receipt_id;
  insert into public.material_receipt_lines(receipt_id, product_variant_id, pieces_per_bag, plug_bags, pieces_received, notes)
  values (v_receipt_id, p_product_variant_id, p_pieces_per_bag, p_bag_count, v_pieces, p_notes);
  insert into public.stock_transactions(stock_type, product_variant_id, quantity_change, unit, source_table, source_id, posted_by, with_bullet)
  values ('raw_plug', p_product_variant_id, v_pieces, 'pieces', 'material_receipts', v_receipt_id, v_user, coalesce(p_with_bullet, false));
  return v_receipt_id;
end;
$receive_plug_stock$;
revoke all on function public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean) from public;
grant execute on function public.receive_plug_stock(uuid, integer, integer, uuid, text, boolean) to authenticated;

create table if not exists public.outsource_people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists outsource_people_active_name_idx
  on public.outsource_people (lower(name)) where active;

create table if not exists public.outsource_issues (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.outsource_people(id),
  product_variant_id uuid not null references public.product_variants(id),
  bullet_batch_id uuid not null references public.bullet_batches(id),
  plug_bags_sent numeric(14,3) not null check (plug_bags_sent > 0),
  pieces_per_bag integer not null check (pieces_per_bag > 0),
  plug_pieces_sent numeric(14,3) not null check (plug_pieces_sent > 0),
  bullet_bags_sent numeric(14,3) not null check (bullet_bags_sent > 0),
  bullets_per_bag integer not null check (bullets_per_bag > 0),
  bullet_pieces_sent numeric(14,3) not null check (bullet_pieces_sent > 0),
  notes text,
  created_by uuid references public.user_profiles(id),
  sent_at timestamptz not null default now()
);
create index if not exists outsource_issues_person_date_idx
  on public.outsource_issues(person_id, sent_at desc);

create table if not exists public.outsource_returns (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.outsource_issues(id),
  finished_pieces numeric(14,3) not null default 0 check (finished_pieces >= 0),
  unused_plug_pieces numeric(14,3) not null default 0 check (unused_plug_pieces >= 0),
  unused_bullet_pieces numeric(14,3) not null default 0 check (unused_bullet_pieces >= 0),
  notes text,
  received_by uuid references public.user_profiles(id),
  received_at timestamptz not null default now(),
  check (finished_pieces + unused_plug_pieces + unused_bullet_pieces > 0)
);
create index if not exists outsource_returns_issue_date_idx
  on public.outsource_returns(issue_id, received_at desc);

do $$
declare table_name text;
begin
  foreach table_name in array array['outsource_people','outsource_issues','outsource_returns'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists %I on public.%I', 'owner read ' || table_name, table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.armms_is_owner())', 'owner read ' || table_name, table_name);
  end loop;
  foreach table_name in array array['products','colors','product_variants','bullet_batches','stock_transactions'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists %I on public.%I', 'authenticated read ' || table_name, table_name);
    execute format('drop policy if exists %I on public.%I', 'owner read ' || table_name, table_name);
    execute format('create policy %I on public.%I for select to authenticated using (public.armms_is_owner())', 'owner read ' || table_name, table_name);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select on public.outsource_people, public.outsource_issues, public.outsource_returns,
  public.products, public.colors, public.product_variants, public.bullet_batches,
  public.stock_transactions, public.stock_balances to authenticated;

create or replace function public.create_outsource_person(p_name text, p_phone text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare result_id uuid;
begin
  if not public.armms_is_owner() then raise exception 'Only the owner can manage outsource people'; end if;
  if nullif(trim(p_name), '') is null then raise exception 'Enter the outsource person name'; end if;
  insert into public.outsource_people(name, phone) values (trim(p_name), nullif(trim(p_phone), ''))
  returning id into result_id;
  return result_id;
exception when unique_violation then
  raise exception 'This active outsource person already exists';
end;
$$;

create or replace function public.archive_outsource_person(p_person_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.armms_is_owner() then raise exception 'Only the owner can remove outsource people'; end if;
  update public.outsource_people set active = false where id = p_person_id and active = true;
  if not found then raise exception 'Outsource person not found'; end if;
end;
$$;

create or replace function public.create_outsource_issue(
  p_person_id uuid,
  p_product_variant_id uuid,
  p_bullet_batch_id uuid,
  p_plug_bags numeric,
  p_pieces_per_bag integer,
  p_bullet_bags numeric,
  p_bullets_per_bag integer,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_product_id uuid;
  v_plug_pieces numeric;
  v_bullet_pieces numeric;
  v_plug_available numeric;
  v_bullets_available numeric;
  v_issue_id uuid;
begin
  if not public.armms_is_owner() then raise exception 'Only the owner can issue outsource stock'; end if;
  if not exists (select 1 from public.outsource_people where id = p_person_id and active) then raise exception 'Select an active outsource person'; end if;
  select p.id into v_product_id
  from public.product_variants v join public.products p on p.id = v.product_id
  where v.id = p_product_variant_id and v.active and p.active;
  if v_product_id is null then raise exception 'Select an active product'; end if;
  if not exists (select 1 from public.bullet_batches where id = p_bullet_batch_id and product_id = v_product_id) then
    raise exception 'Select a bullet batch for the same product';
  end if;
  if p_plug_bags is null or p_plug_bags <= 0 or p_pieces_per_bag is null or p_pieces_per_bag <= 0 then
    raise exception 'Enter positive plug bags and pieces per bag';
  end if;
  if p_bullet_bags is null or p_bullet_bags <= 0 or p_bullets_per_bag is null or p_bullets_per_bag <= 0 then
    raise exception 'Enter positive bullet bags and bullets per bag';
  end if;

  v_plug_pieces := p_plug_bags * p_pieces_per_bag;
  v_bullet_pieces := p_bullet_bags * p_bullets_per_bag;
  select coalesce(sum(quantity_change), 0) into v_plug_available
  from public.stock_transactions
  where stock_type = 'raw_plug' and product_variant_id = p_product_variant_id and with_bullet = false;
  select coalesce(sum(quantity_change), 0) into v_bullets_available
  from public.stock_transactions
  where stock_type = 'bullet' and bullet_batch_id = p_bullet_batch_id;

  if v_plug_pieces > v_plug_available then raise exception 'Not enough without-bullet plug stock. Available: % pieces', v_plug_available; end if;
  if v_bullet_pieces > v_bullets_available then raise exception 'Not enough bullet stock in this batch. Available: % bullets', v_bullets_available; end if;

  insert into public.outsource_issues(
    person_id, product_variant_id, bullet_batch_id, plug_bags_sent, pieces_per_bag,
    plug_pieces_sent, bullet_bags_sent, bullets_per_bag, bullet_pieces_sent, notes, created_by
  ) values (
    p_person_id, p_product_variant_id, p_bullet_batch_id, p_plug_bags, p_pieces_per_bag,
    v_plug_pieces, p_bullet_bags, p_bullets_per_bag, v_bullet_pieces, p_notes, v_user
  ) returning id into v_issue_id;

  insert into public.stock_transactions(stock_type, product_variant_id, quantity_change, unit, source_table, source_id, posted_by, with_bullet)
  values ('raw_plug', p_product_variant_id, -v_plug_pieces, 'pieces', 'outsource_issues', v_issue_id, v_user, false);
  insert into public.stock_transactions(stock_type, bullet_batch_id, quantity_change, unit, source_table, source_id, posted_by)
  values ('bullet', p_bullet_batch_id, -v_bullet_pieces, 'bullets', 'outsource_issues', v_issue_id, v_user);
  return v_issue_id;
end;
$$;

create or replace function public.record_outsource_return(
  p_issue_id uuid,
  p_finished_pieces numeric default 0,
  p_unused_plug_pieces numeric default 0,
  p_unused_bullet_pieces numeric default 0,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_issue public.outsource_issues%rowtype;
  v_finished_before numeric;
  v_plugs_returned_before numeric;
  v_bullets_returned_before numeric;
  v_plugs_left numeric;
  v_bullets_left numeric;
  v_return_id uuid;
begin
  if not public.armms_is_owner() then raise exception 'Only the owner can record outsource returns'; end if;
  select * into v_issue from public.outsource_issues where id = p_issue_id for update;
  if not found then raise exception 'Outsource issue not found'; end if;
  if coalesce(p_finished_pieces, 0) < 0 or coalesce(p_unused_plug_pieces, 0) < 0 or coalesce(p_unused_bullet_pieces, 0) < 0
    or coalesce(p_finished_pieces, 0) + coalesce(p_unused_plug_pieces, 0) + coalesce(p_unused_bullet_pieces, 0) <= 0 then
    raise exception 'Enter at least one positive returned quantity';
  end if;

  select coalesce(sum(finished_pieces), 0), coalesce(sum(unused_plug_pieces), 0), coalesce(sum(unused_bullet_pieces), 0)
  into v_finished_before, v_plugs_returned_before, v_bullets_returned_before
  from public.outsource_returns where issue_id = p_issue_id;

  v_plugs_left := v_issue.plug_pieces_sent - v_finished_before - v_plugs_returned_before;
  v_bullets_left := v_issue.bullet_pieces_sent - v_finished_before - v_bullets_returned_before;
  if coalesce(p_finished_pieces, 0) > least(v_plugs_left, v_bullets_left) then
    raise exception 'Finished pieces exceed the remaining plugs or bullets sent';
  end if;
  if coalesce(p_unused_plug_pieces, 0) > v_plugs_left - coalesce(p_finished_pieces, 0) then
    raise exception 'Returned plugs exceed the remaining plug balance';
  end if;
  if coalesce(p_unused_bullet_pieces, 0) > v_bullets_left - coalesce(p_finished_pieces, 0) then
    raise exception 'Returned bullets exceed the remaining bullet balance';
  end if;

  insert into public.outsource_returns(issue_id, finished_pieces, unused_plug_pieces, unused_bullet_pieces, notes, received_by)
  values (p_issue_id, coalesce(p_finished_pieces, 0), coalesce(p_unused_plug_pieces, 0), coalesce(p_unused_bullet_pieces, 0), p_notes, v_user)
  returning id into v_return_id;

  if coalesce(p_finished_pieces, 0) > 0 then
    insert into public.stock_transactions(stock_type, product_variant_id, quantity_change, unit, source_table, source_id, posted_by)
    values ('finished_goods', v_issue.product_variant_id, p_finished_pieces, 'pieces', 'outsource_returns', v_return_id, v_user);
  end if;
  if coalesce(p_unused_plug_pieces, 0) > 0 then
    insert into public.stock_transactions(stock_type, product_variant_id, quantity_change, unit, source_table, source_id, posted_by, with_bullet)
    values ('raw_plug', v_issue.product_variant_id, p_unused_plug_pieces, 'pieces', 'outsource_returns', v_return_id, v_user, false);
  end if;
  if coalesce(p_unused_bullet_pieces, 0) > 0 then
    insert into public.stock_transactions(stock_type, bullet_batch_id, quantity_change, unit, source_table, source_id, posted_by)
    values ('bullet', v_issue.bullet_batch_id, p_unused_bullet_pieces, 'bullets', 'outsource_returns', v_return_id, v_user);
  end if;
  return v_return_id;
end;
$$;

revoke all on function public.create_outsource_person(text, text) from public;
revoke all on function public.archive_outsource_person(uuid) from public;
revoke all on function public.create_outsource_issue(uuid, uuid, uuid, numeric, integer, numeric, integer, text) from public;
revoke all on function public.record_outsource_return(uuid, numeric, numeric, numeric, text) from public;
grant execute on function public.create_outsource_person(text, text) to authenticated;
grant execute on function public.archive_outsource_person(uuid) to authenticated;
grant execute on function public.create_outsource_issue(uuid, uuid, uuid, numeric, integer, numeric, integer, text) to authenticated;
grant execute on function public.record_outsource_return(uuid, numeric, numeric, numeric, text) to authenticated;

notify pgrst, 'reload schema';
