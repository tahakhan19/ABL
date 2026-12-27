-- ARMMS foundation schema. Live balances are derived from append-only ledgers.
create extension if not exists pgcrypto;
create type public.armms_role as enum ('owner','admin','manager','operator','viewer');
create type public.document_status as enum ('draft','posted','reversed');
create type public.stock_kind as enum ('raw_plug','bullet','finished_goods');
create type public.worker_balance_kind as enum ('plug','bullet');

create table public.user_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', role public.armms_role not null default 'viewer', active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.products (
 id uuid primary key default gen_random_uuid(), code text not null unique check (code in ('6FT','N50','ZL')), name text not null,
 plug_pieces_per_bag integer not null check (plug_pieces_per_bag > 0),
 standard_bullets_per_bag integer check (standard_bullets_per_bag > 0),
 standard_plug_bags_per_bullet_bag numeric(8,2) check (standard_plug_bags_per_bullet_bag > 0), active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check ((code='ZL' and standard_bullets_per_bag is null and standard_plug_bags_per_bullet_bag is null) or (code in ('6FT','N50') and standard_bullets_per_bag is not null and standard_plug_bags_per_bullet_bag is not null))
);
create table public.colors (id uuid primary key default gen_random_uuid(), name text not null unique, active boolean not null default true, created_at timestamptz not null default now());
create table public.product_variants (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id), color_id uuid not null references public.colors(id),
 with_logo boolean not null, quality text not null check (quality in ('regular','export')), active boolean not null default true,
 created_at timestamptz not null default now(), unique(product_id,color_id,with_logo,quality)
);
create table public.suppliers (
 id uuid primary key default gen_random_uuid(), name text not null, phone text, address text, notes text, active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mold_operators (
 id uuid primary key default gen_random_uuid(), supplier_id uuid references public.suppliers(id), name text not null, phone text, notes text,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.vendors (
 id uuid primary key default gen_random_uuid(), name text not null, phone text, address text, notes text, active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.workers (
 id uuid primary key default gen_random_uuid(), worker_code text unique, name text not null, phone text, address text, notes text,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.challans (
 id uuid primary key default gen_random_uuid(), challan_number text not null unique,
 challan_type text not null check (challan_type in ('material_receipt','bullet_receipt','material_issue','finished_return','adjustment')),
 issue_date date not null default current_date, notes text, created_by uuid references public.user_profiles(id), created_at timestamptz not null default now()
);
create table public.material_receipts (
 id uuid primary key default gen_random_uuid(), challan_id uuid not null unique references public.challans(id),
 supplier_id uuid references public.suppliers(id), mold_operator_id uuid references public.mold_operators(id),
 status public.document_status not null default 'draft', received_on date not null default current_date, notes text, posted_at timestamptz,
 created_by uuid references public.user_profiles(id), created_at timestamptz not null default now(),
 check ((status='draft' and posted_at is null) or (status<>'draft' and posted_at is not null))
);
create table public.material_receipt_lines (
 id uuid primary key default gen_random_uuid(), receipt_id uuid not null references public.material_receipts(id),
 product_variant_id uuid not null references public.product_variants(id), plug_bags numeric(14,3) not null check (plug_bags>0),
 pieces_received numeric(14,3) not null check (pieces_received>0), notes text, created_at timestamptz not null default now()
);
create table public.bullet_receipts (
 id uuid primary key default gen_random_uuid(), challan_id uuid not null unique references public.challans(id), supplier_id uuid references public.suppliers(id),
 status public.document_status not null default 'draft', received_on date not null default current_date, notes text, posted_at timestamptz,
 created_by uuid references public.user_profiles(id), created_at timestamptz not null default now(),
 check ((status='draft' and posted_at is null) or (status<>'draft' and posted_at is not null))
);
-- Each row is an actual batch. ZL quantity is required per batch and is never inferred.
create table public.bullet_batches (
 id uuid primary key default gen_random_uuid(), receipt_id uuid not null references public.bullet_receipts(id), product_id uuid not null references public.products(id),
 batch_reference text, bullet_bags numeric(14,3) check (bullet_bags>0), actual_bullets numeric(14,3) not null check (actual_bullets>0),
 notes text, created_at timestamptz not null default now()
);
create table public.material_issues (
 id uuid primary key default gen_random_uuid(), challan_id uuid not null unique references public.challans(id), worker_id uuid not null references public.workers(id),
 status public.document_status not null default 'draft', issued_on date not null default current_date, notes text, posted_at timestamptz,
 created_by uuid references public.user_profiles(id), created_at timestamptz not null default now(),
 check ((status='draft' and posted_at is null) or (status<>'draft' and posted_at is not null))
);
create table public.material_issue_lines (
 id uuid primary key default gen_random_uuid(), issue_id uuid not null references public.material_issues(id), product_variant_id uuid not null references public.product_variants(id),
 plug_bags numeric(14,3) not null check (plug_bags>0), pieces_issued numeric(14,3) not null check (pieces_issued>0),
 expected_bullets numeric(14,3) check (expected_bullets>=0), notes text, created_at timestamptz not null default now()
);
create table public.bullet_issues (
 id uuid primary key default gen_random_uuid(), issue_id uuid not null references public.material_issues(id), bullet_batch_id uuid not null references public.bullet_batches(id),
 bullets_issued numeric(14,3) not null check (bullets_issued>0), notes text, created_at timestamptz not null default now(), unique(issue_id,bullet_batch_id)
);
create table public.finished_goods_receipts (
 id uuid primary key default gen_random_uuid(), challan_id uuid not null unique references public.challans(id), issue_id uuid not null references public.material_issues(id),
 worker_id uuid not null references public.workers(id), received_on date not null default current_date, status public.document_status not null default 'draft',
 remarks text, posted_at timestamptz, created_by uuid references public.user_profiles(id), created_at timestamptz not null default now(),
 check ((status='draft' and posted_at is null) or (status<>'draft' and posted_at is not null))
);
create table public.finished_goods_receipt_lines (
 id uuid primary key default gen_random_uuid(), receipt_id uuid not null references public.finished_goods_receipts(id),
 product_variant_id uuid not null references public.product_variants(id), finished_bags numeric(14,3) not null default 0 check (finished_bags>=0),
 finished_pieces numeric(14,3) not null default 0 check (finished_pieces>=0), rejected_plugs numeric(14,3) not null default 0 check (rejected_plugs>=0),
 unprocessed_plugs_returned numeric(14,3) not null default 0 check (unprocessed_plugs_returned>=0), bullets_consumed numeric(14,3) not null default 0 check (bullets_consumed>=0),
 damaged_bullets numeric(14,3) not null default 0 check (damaged_bullets>=0), unused_bullets_returned numeric(14,3) not null default 0 check (unused_bullets_returned>=0),
 notes text, created_at timestamptz not null default now()
);
create table public.rejection_records (
 id uuid primary key default gen_random_uuid(), receipt_line_id uuid references public.finished_goods_receipt_lines(id), worker_id uuid references public.workers(id),
 product_variant_id uuid references public.product_variants(id), material_kind text not null check (material_kind in ('plug','bullet')), reason text not null,
 quantity numeric(14,3) not null check (quantity>0), recorded_on date not null default current_date, notes text, created_at timestamptz not null default now()
);
-- Append-only stock journal. Balances are sums of signed posted movements.
create table public.stock_transactions (
 id uuid primary key default gen_random_uuid(), stock_type public.stock_kind not null, product_variant_id uuid references public.product_variants(id),
 bullet_batch_id uuid references public.bullet_batches(id), quantity_change numeric(14,3) not null check (quantity_change<>0),
 unit text not null check (unit in ('pieces','bullets')), source_table text not null, source_id uuid not null,
 reversal_of uuid references public.stock_transactions(id), posted_by uuid references public.user_profiles(id), posted_at timestamptz not null default now(),
 check ((stock_type='bullet' and bullet_batch_id is not null and product_variant_id is null and unit='bullets') or
        (stock_type in ('raw_plug','finished_goods') and product_variant_id is not null and bullet_batch_id is null and unit='pieces'))
);
create table public.worker_ledger (
 id uuid primary key default gen_random_uuid(), worker_id uuid not null references public.workers(id), balance_kind public.worker_balance_kind not null,
 product_variant_id uuid references public.product_variants(id), bullet_batch_id uuid references public.bullet_batches(id),
 quantity_change numeric(14,3) not null check (quantity_change<>0), unit text not null check (unit in ('pieces','bullets')),
 movement_type text not null check (movement_type in ('issued','finished','rejected','returned','consumed','damaged','adjustment','reversal')),
 source_table text not null, source_id uuid not null, reversal_of uuid references public.worker_ledger(id),
 posted_by uuid references public.user_profiles(id), posted_at timestamptz not null default now(),
 check ((balance_kind='plug' and product_variant_id is not null and bullet_batch_id is null and unit='pieces') or
        (balance_kind='bullet' and bullet_batch_id is not null and unit='bullets'))
);

create index product_variants_product_idx on public.product_variants(product_id,active);
create index material_receipts_date_idx on public.material_receipts(received_on desc);
create index bullet_receipts_date_idx on public.bullet_receipts(received_on desc);
create index bullet_batches_product_idx on public.bullet_batches(product_id,created_at desc);
create index material_issues_worker_date_idx on public.material_issues(worker_id,issued_on desc);
create index finished_receipts_issue_idx on public.finished_goods_receipts(issue_id,received_on desc);
create index stock_transactions_variant_idx on public.stock_transactions(product_variant_id,posted_at desc) where product_variant_id is not null;
create index stock_transactions_bullet_idx on public.stock_transactions(bullet_batch_id,posted_at desc) where bullet_batch_id is not null;
create index worker_ledger_balance_idx on public.worker_ledger(worker_id,balance_kind,posted_at desc);
create index worker_ledger_variant_idx on public.worker_ledger(product_variant_id,worker_id) where product_variant_id is not null;

create view public.stock_balances as
 select stock_type,product_variant_id,bullet_batch_id,unit,sum(quantity_change)::numeric(14,3) as quantity_on_hand
 from public.stock_transactions group by stock_type,product_variant_id,bullet_batch_id,unit;
create view public.worker_balances as
 select worker_id,balance_kind,product_variant_id,bullet_batch_id,unit,sum(quantity_change)::numeric(14,3) as quantity_outstanding
 from public.worker_ledger group by worker_id,balance_kind,product_variant_id,bullet_batch_id,unit;
create view public.dashboard_summary as
 select coalesce((select sum(quantity_on_hand) from public.stock_balances where stock_type='raw_plug'),0)::numeric(14,3) as raw_plug_pieces,
 coalesce((select sum(quantity_on_hand) from public.stock_balances where stock_type='bullet'),0)::numeric(14,3) as bullet_quantity,
 coalesce((select sum(quantity_on_hand) from public.stock_balances where stock_type='finished_goods'),0)::numeric(14,3) as finished_pieces,
 coalesce((select sum(quantity_outstanding) from public.worker_balances where balance_kind='plug'),0)::numeric(14,3) as worker_plug_pieces,
 coalesce((select sum(quantity_outstanding) from public.worker_balances where balance_kind='bullet'),0)::numeric(14,3) as worker_bullets,
 (select count(*) from public.workers where active) as active_workers;

-- Reads are available to signed-in staff. Table writes are reserved for atomic
-- server posting operations, which are added in the next phase.
do $$
declare t text;
begin
 foreach t in array array['user_profiles','products','colors','product_variants','suppliers','mold_operators','vendors','workers','challans',
 'material_receipts','material_receipt_lines','bullet_receipts','bullet_batches','material_issues','material_issue_lines','bullet_issues',
 'finished_goods_receipts','finished_goods_receipt_lines','rejection_records','stock_transactions','worker_ledger'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('create policy "authenticated read %1$s" on public.%1$I for select to authenticated using (true)',t);
 end loop;
end $$;
grant select on public.stock_balances,public.worker_balances,public.dashboard_summary to authenticated;

-- Catalog specifications only; no on-hand inventory is seeded.
insert into public.products(code,name,plug_pieces_per_bag,standard_bullets_per_bag,standard_plug_bags_per_bullet_bag)
 values ('6FT','6FT',1500,6000,4),('N50','N50',2500,10000,4),('ZL','ZL',5000,null,null) on conflict(code) do nothing;
insert into public.colors(name) values ('Blue'),('Orange') on conflict(name) do nothing;

