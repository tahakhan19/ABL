-- Upgrade installations that already applied the original ARMMS foundation.
alter table public.products drop constraint if exists products_code_check;
alter table public.products alter column plug_pieces_per_bag drop not null;
create unique index if not exists products_name_ci_idx on public.products(lower(name));
alter table public.material_receipts add column if not exists vendor_id uuid references public.vendors(id);
alter table public.bullet_receipts add column if not exists vendor_id uuid references public.vendors(id);
alter table public.material_receipt_lines add column if not exists pieces_per_bag integer;
update public.material_receipt_lines l set pieces_per_bag=coalesce(p.plug_pieces_per_bag,1)
from public.product_variants v join public.products p on p.id=v.product_id where v.id=l.product_variant_id and l.pieces_per_bag is null;
alter table public.material_receipt_lines alter column pieces_per_bag set not null;
create unique index if not exists vendors_name_ci_idx on public.vendors(lower(name));

create or replace function public.create_vendor(p_name text)
returns uuid language plpgsql security definer set search_path=public as $$
declare result_id uuid;
begin
 if not exists (select 1 from public.user_profiles where id=auth.uid() and active and role in ('owner','admin','manager')) then raise exception 'You do not have permission to manage vendors'; end if;
 if nullif(trim(p_name),'') is null then raise exception 'Vendor name is required'; end if;
 insert into public.vendors(name) values(trim(p_name)) returning id into result_id;
 return result_id;
exception when unique_violation then raise exception 'This vendor already exists';
end $$;

create or replace function public.create_product(p_name text,p_color_name text,p_with_logo boolean default true,p_quality text default 'regular')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_product_id uuid; v_color_id uuid; v_name text:=trim(p_name);
begin
 if not exists (select 1 from public.user_profiles where id=auth.uid() and active and role in ('owner','admin','manager')) then raise exception 'You do not have permission to manage the product catalog'; end if;
 if nullif(v_name,'') is null or nullif(trim(p_color_name),'') is null then raise exception 'Product name and color are required'; end if;
 if p_quality not in ('regular','export') then raise exception 'Choose Regular or Export quality'; end if;
 if not p_with_logo and p_quality <> 'export' then raise exception 'Without logo products are configured as Export quality'; end if;
 insert into public.products(code,name,plug_pieces_per_bag) values(v_name,v_name,null) on conflict do nothing;
 select id into v_product_id from public.products where lower(name)=lower(v_name);
 if v_product_id is null then raise exception 'Could not create product'; end if;
 insert into public.colors(name) values(trim(p_color_name)) on conflict(name) do update set active=true returning id into v_color_id;
 insert into public.product_variants(product_id,color_id,with_logo,quality) values(v_product_id,v_color_id,p_with_logo,p_quality) returning id into v_product_id;
 return v_product_id;
exception when unique_violation then raise exception 'This product color and quality variation already exists';
end $$;

drop function if exists public.receive_plug_stock(uuid,numeric,text);
create or replace function public.receive_plug_stock(p_product_variant_id uuid,p_pieces_per_bag integer,p_bag_count integer,p_vendor_id uuid default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_receipt_id uuid; v_challan_id uuid; v_pieces numeric;
 v_challan_number text:='MR-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,5);
begin
 if not exists (select 1 from public.user_profiles where id=v_user and active and role in ('owner','admin','manager','operator')) then raise exception 'You do not have permission to post inventory'; end if;
 if p_pieces_per_bag is null or p_pieces_per_bag<=0 then raise exception 'Enter pieces per bag'; end if;
 if p_bag_count is null or p_bag_count<=0 then raise exception 'Enter a positive number of bags'; end if;
 if not exists (select 1 from public.product_variants v join public.products p on p.id=v.product_id where v.id=p_product_variant_id and v.active and p.active) then raise exception 'Select an active product'; end if;
 if p_vendor_id is not null and not exists (select 1 from public.vendors where id=p_vendor_id and active) then raise exception 'Select an active vendor'; end if;
 v_pieces:=p_pieces_per_bag::numeric*p_bag_count::numeric;
 insert into public.challans(challan_number,challan_type,notes,created_by) values(v_challan_number,'material_receipt',p_notes,v_user) returning id into v_challan_id;
 insert into public.material_receipts(challan_id,vendor_id,status,notes,posted_at,created_by) values(v_challan_id,p_vendor_id,'posted',p_notes,now(),v_user) returning id into v_receipt_id;
 insert into public.material_receipt_lines(receipt_id,product_variant_id,pieces_per_bag,plug_bags,pieces_received,notes) values(v_receipt_id,p_product_variant_id,p_pieces_per_bag,p_bag_count,v_pieces,p_notes);
 insert into public.stock_transactions(stock_type,product_variant_id,quantity_change,unit,source_table,source_id,posted_by) values('raw_plug',p_product_variant_id,v_pieces,'pieces','material_receipts',v_receipt_id,v_user);
 return v_receipt_id;
end $$;

drop function if exists public.receive_bullet_batch(uuid,numeric,text,text);
create or replace function public.receive_bullet_batch(p_product_id uuid,p_actual_bullets numeric,p_batch_reference text default null,p_notes text default null,p_vendor_id uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_receipt_id uuid; v_challan_id uuid; v_batch_id uuid;
 v_challan_number text:='BR-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,5);
begin
 if not exists (select 1 from public.user_profiles where id=v_user and active and role in ('owner','admin','manager','operator')) then raise exception 'You do not have permission to post inventory'; end if;
 if p_actual_bullets is null or p_actual_bullets<=0 or p_actual_bullets<>trunc(p_actual_bullets) then raise exception 'Enter the actual positive whole bullet count'; end if;
 if not exists (select 1 from public.products where id=p_product_id and active) then raise exception 'Select an active product'; end if;
 if p_vendor_id is not null and not exists (select 1 from public.vendors where id=p_vendor_id and active) then raise exception 'Select an active vendor'; end if;
 insert into public.challans(challan_number,challan_type,notes,created_by) values(v_challan_number,'bullet_receipt',p_notes,v_user) returning id into v_challan_id;
 insert into public.bullet_receipts(challan_id,vendor_id,status,notes,posted_at,created_by) values(v_challan_id,p_vendor_id,'posted',p_notes,now(),v_user) returning id into v_receipt_id;
 insert into public.bullet_batches(receipt_id,product_id,batch_reference,actual_bullets,notes) values(v_receipt_id,p_product_id,nullif(trim(p_batch_reference),''),p_actual_bullets,p_notes) returning id into v_batch_id;
 insert into public.stock_transactions(stock_type,bullet_batch_id,quantity_change,unit,source_table,source_id,posted_by) values('bullet',v_batch_id,p_actual_bullets,'bullets','bullet_receipts',v_receipt_id,v_user);
 return v_batch_id;
end $$;

revoke all on function public.create_vendor(text) from public;
revoke all on function public.create_product(text,text,boolean,text) from public;
revoke all on function public.receive_plug_stock(uuid,integer,integer,uuid,text) from public;
revoke all on function public.receive_bullet_batch(uuid,numeric,text,text,uuid) from public;
grant execute on function public.create_vendor(text) to authenticated;
grant execute on function public.create_product(text,text,boolean,text) to authenticated;
grant execute on function public.receive_plug_stock(uuid,integer,integer,uuid,text) to authenticated;
grant execute on function public.receive_bullet_batch(uuid,numeric,text,text,uuid) to authenticated;

