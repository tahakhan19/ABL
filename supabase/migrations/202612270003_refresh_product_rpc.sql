-- Ensure the product-creation RPC is present and visible to PostgREST.
create or replace function public.create_product(p_name text,p_color_name text,p_with_logo boolean default true,p_quality text default 'regular')
returns uuid language plpgsql security definer set search_path=public as $$
declare v_product_id uuid; v_color_id uuid; v_variant_id uuid; v_name text:=trim(p_name);
begin
 if not exists (select 1 from public.user_profiles where id=auth.uid() and active and role in ('owner','admin','manager')) then
  raise exception 'You do not have permission to manage the product catalog';
 end if;
 if nullif(v_name,'') is null or nullif(trim(p_color_name),'') is null then raise exception 'Product name and color are required'; end if;
 if p_quality not in ('regular','export') then raise exception 'Choose Regular or Export quality'; end if;
 if not p_with_logo and p_quality <> 'export' then raise exception 'Without logo products are configured as Export quality'; end if;
 insert into public.products(code,name,plug_pieces_per_bag) values(v_name,v_name,null) on conflict do nothing;
 select id into v_product_id from public.products where lower(name)=lower(v_name);
 if v_product_id is null then raise exception 'Could not create product'; end if;
 insert into public.colors(name) values(trim(p_color_name)) on conflict(name) do update set active=true returning id into v_color_id;
 insert into public.product_variants(product_id,color_id,with_logo,quality)
 values(v_product_id,v_color_id,p_with_logo,p_quality) returning id into v_variant_id;
 return v_variant_id;
exception when unique_violation then raise exception 'This product color and quality variation already exists';
end $$;

revoke all on function public.create_product(text,text,boolean,text) from public;
grant execute on function public.create_product(text,text,boolean,text) to authenticated;
notify pgrst, 'reload schema';

