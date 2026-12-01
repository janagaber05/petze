-- Phase 4c hardening:
-- 1) Promotions readable by staff + store members only (not customers)
-- 2) preview_promo SECURITY DEFINER RPC for single-code eligibility
-- 3) promotions_public_v for banner/label display (no codes)
-- 4) submit_prescription creates + attaches Rx in one transaction

-- -----------------------------------------------------------------------------
-- is_public flag + public offers view (labels only — never codes)
-- -----------------------------------------------------------------------------

alter table public.promotions
  add column if not exists is_public boolean not null default false;

comment on column public.promotions.is_public is
  'When true, offer label/discount may appear on promotions_public_v (never the code).';

-- security_invoker=false so the view owner can expose public rows without
-- granting customers SELECT on promotions (RLS blocks the table).
create or replace view public.promotions_public_v
with (security_invoker = false)
as
select
  p.id,
  p.scope,
  p.store_id,
  p.name_en,
  p.name_ar,
  p.offer_label_en,
  p.offer_label_ar,
  p.discount_type,
  p.discount_value,
  p.max_discount_amount,
  p.min_order_amount,
  p.starts_at,
  p.ends_at
from public.promotions p
where p.is_public = true
  and p.is_enabled = true
  and p.deleted_at is null
  and (p.starts_at is null or p.starts_at <= timezone('utc', now()))
  and (p.ends_at is null or p.ends_at >= timezone('utc', now()));

comment on view public.promotions_public_v is
  'Public offer banners: name/label/discount only — never promo codes.';

grant select on public.promotions_public_v to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Tighten promotions_select: staff + store members only
-- -----------------------------------------------------------------------------

drop policy if exists promotions_select on public.promotions;

create policy promotions_select on public.promotions
  for select to authenticated
  using (
    public.is_staff()
    or (store_id is not null and public.is_store_member(store_id))
  );

-- -----------------------------------------------------------------------------
-- preview_promo — same eligibility rules as place_order (single code lookup)
-- -----------------------------------------------------------------------------

create or replace function public.preview_promo(
  p_code text,
  p_store_id uuid,
  p_subtotal_amount int
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := nullif(trim(coalesce(p_code, '')), '');
  v_subtotal int := greatest(0, coalesce(p_subtotal_amount, 0));
  v_store public.stores%rowtype;
  v_promo public.promotions%rowtype;
  v_prior_orders int;
  v_user_redemptions int;
  v_discount int := 0;
  v_delivery_fee int := 0;
  v_label text;
begin
  if v_uid is null then
    return jsonb_build_object(
      'valid', false,
      'reason', 'not authenticated',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_code is null then
    return jsonb_build_object(
      'valid', false,
      'reason', 'invalid promo code',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if p_store_id is null then
    return jsonb_build_object(
      'valid', false,
      'reason', 'store required',
      'discount_amount', 0,
      'label', null
    );
  end if;

  select * into v_store
  from public.stores s
  where s.id = p_store_id
    and s.deleted_at is null;

  if not found then
    return jsonb_build_object(
      'valid', false,
      'reason', 'store not found',
      'discount_amount', 0,
      'label', null
    );
  end if;

  v_delivery_fee := coalesce(v_store.delivery_fee_amount, 0);

  -- Exact code match (case-insensitive equality), prefer store-scoped then platform
  select * into v_promo
  from public.promotions pr
  where pr.deleted_at is null
    and pr.is_enabled = true
    and pr.code <> ''
    and lower(pr.code) = lower(v_code)
    and (
      (pr.scope = 'store' and pr.store_id = v_store.id)
      or pr.scope = 'platform'
    )
  order by case when pr.scope = 'store' then 0 else 1 end
  limit 1;

  if not found then
    return jsonb_build_object(
      'valid', false,
      'reason', 'invalid promo code',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.starts_at is not null
     and v_promo.starts_at > timezone('utc', now()) then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo not started',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.ends_at is not null
     and v_promo.ends_at < timezone('utc', now()) then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo expired',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_subtotal < v_promo.min_order_amount then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo min order not met',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.applies_to = 'stores'
     and not (v_store.id = any (v_promo.store_ids)) then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo does not apply to this store',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.applies_to = 'vendor_types'
     and not (v_store.store_type = any (v_promo.vendor_types)) then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo does not apply to this vendor type',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.new_customers_only then
    select count(*) into v_prior_orders
    from public.orders o
    where o.customer_id = v_uid
      and o.deleted_at is null
      and o.status <> 'cancelled';

    if v_prior_orders > 0 then
      return jsonb_build_object(
        'valid', false,
        'reason', 'promo is for new customers only',
        'discount_amount', 0,
        'label', null
      );
    end if;
  end if;

  if v_promo.usage_limit is not null
     and v_promo.usage_limit > 0
     and v_promo.used_count >= v_promo.usage_limit then
    return jsonb_build_object(
      'valid', false,
      'reason', 'promo usage limit reached',
      'discount_amount', 0,
      'label', null
    );
  end if;

  if v_promo.per_user_limit is not null and v_promo.per_user_limit > 0 then
    select count(*) into v_user_redemptions
    from public.promotion_redemptions r
    where r.promo_id = v_promo.id
      and r.profile_id = v_uid;

    if v_user_redemptions >= v_promo.per_user_limit then
      return jsonb_build_object(
        'valid', false,
        'reason', 'promo per-user limit reached',
        'discount_amount', 0,
        'label', null
      );
    end if;
  end if;

  -- Preview uses cart subtotal as eligible amount (line-level applies_to refined at place_order)
  case v_promo.discount_type
    when 'percent' then
      v_discount := (v_subtotal * v_promo.discount_value) / 100;
      if v_promo.max_discount_amount is not null then
        v_discount := least(v_discount, v_promo.max_discount_amount);
      end if;
    when 'fixed' then
      v_discount := least(v_promo.discount_value, v_subtotal);
    when 'free_delivery' then
      v_discount := v_delivery_fee;
    when 'bogo' then
      v_discount := 0; -- needs line qty; place_order is authoritative
    else
      v_discount := 0;
  end case;

  v_discount := greatest(0, least(v_discount, v_subtotal + v_delivery_fee));

  v_label := coalesce(
    nullif(trim(v_promo.offer_label_en), ''),
    nullif(trim(v_promo.name_en), ''),
    v_promo.code
  );

  return jsonb_build_object(
    'valid', true,
    'reason', null,
    'discount_amount', v_discount,
    'label', v_label
  );
end;
$$;

comment on function public.preview_promo(text, uuid, int) is
  'SECURITY DEFINER: validate one promo code for a store/subtotal; returns {valid,reason,discount_amount,label}. No promo table read for customers.';

grant execute on function public.preview_promo(text, uuid, int) to authenticated;

revoke execute on function public.preview_promo(text, uuid, int) from anon, public;

-- -----------------------------------------------------------------------------
-- submit_prescription — create pending Rx from order items + attach (one txn)
-- -----------------------------------------------------------------------------

create or replace function public.submit_prescription(
  p_order_id uuid,
  p_image_urls text[],
  p_pet_id uuid default null,
  p_notes text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_rx_id uuid;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_order_id is null then
    raise exception 'order required' using errcode = 'P0001';
  end if;

  if p_image_urls is null or coalesce(cardinality(p_image_urls), 0) = 0 then
    raise exception 'prescription image required' using errcode = 'P0001';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.deleted_at is null
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0001';
  end if;

  if v_order.customer_id <> v_uid and not public.is_staff() then
    raise exception 'not your order' using errcode = '42501';
  end if;

  if v_order.status not in ('new', 'scheduled') then
    raise exception 'prescription can only be attached to new/scheduled orders'
      using errcode = 'P0001';
  end if;

  if v_order.prescription_id is not null then
    raise exception 'order already has a prescription' using errcode = 'P0001';
  end if;

  if p_pet_id is not null then
    if not exists (
      select 1
      from public.pets pet
      where pet.id = p_pet_id
        and pet.owner_id = v_order.customer_id
        and pet.deleted_at is null
    ) and not public.is_staff() then
      raise exception 'not your pet' using errcode = '42501';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_id', oi.product_id,
        'name', oi.name_en,
        'qty', oi.qty,
        'requires_rx', true
      )
      order by oi.created_at, oi.id
    ),
    '[]'::jsonb
  )
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  insert into public.prescriptions (
    store_id,
    order_id,
    customer_id,
    pet_id,
    status,
    image_urls,
    items,
    notes
  )
  values (
    v_order.store_id,
    v_order.id,
    v_order.customer_id,
    p_pet_id,
    'pending'::public.prescription_status,
    p_image_urls,
    v_items,
    nullif(trim(coalesce(p_notes, '')), '')
  )
  returning id into v_rx_id;

  update public.orders
  set prescription_id = v_rx_id,
      requires_prescription = true,
      updated_at = timezone('utc', now())
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

comment on function public.submit_prescription(uuid, text[], uuid, text) is
  'SECURITY DEFINER: create pending prescription from order items and attach in one transaction.';

grant execute on function public.submit_prescription(uuid, text[], uuid, text) to authenticated;

revoke execute on function public.submit_prescription(uuid, text[], uuid, text) from anon, public;
