-- Phase 4j-fix: lock suspend columns, is_active_user gates, restore staff rule.
-- TODO(Phase 5): Edge Function admin-ban-user (service role) should set
-- auth.users.banned_until via supabase.auth.admin.updateUserById after suspend_user,
-- and clear it on restore_user. Until then, rely on is_active_user() + RLS/RPC gates.

-- -----------------------------------------------------------------------------
-- 1. is_active_user helper
-- -----------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.deleted_at is null
      and p.suspended_at is null
  );
$$;

revoke all on function public.is_active_user() from public;
grant execute on function public.is_active_user() to authenticated;

comment on function public.is_active_user() is
  'True when auth.uid() has a non-deleted, non-suspended profile.';

-- -----------------------------------------------------------------------------
-- 2. protect_profile: lock suspended_at / suspend_reason (GUC like role)
-- -----------------------------------------------------------------------------

create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
as $$
declare
  v_allow text;
begin
  if public.is_service_role() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.requested_role is distinct from old.requested_role then
    begin
      v_allow := current_setting('petze.allow_role_change', true);
    exception
      when others then
        v_allow := null;
    end;
    if v_allow is distinct from 'on' then
      raise exception 'profiles.role/requested_role only via admin_set_role'
        using errcode = '42501';
    end if;
  end if;

  if new.suspended_at is distinct from old.suspended_at
     or new.suspend_reason is distinct from old.suspend_reason then
    begin
      v_allow := current_setting('petze.allow_user_suspend', true);
    exception
      when others then
        v_allow := null;
    end;
    if v_allow is distinct from 'on' then
      raise exception 'profiles.suspended_at/suspend_reason only via suspend_user/restore_user'
        using errcode = '42501';
    end if;
  end if;

  if new.is_verified is distinct from old.is_verified
     and not public.is_staff() then
    raise exception 'profiles.is_verified can only be changed by staff'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. suspend_user / restore_user with GUC + restore staff gate
-- -----------------------------------------------------------------------------

create or replace function public.suspend_user(
  p_profile_id uuid,
  p_reason text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.profiles%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_profile_id is not distinct from v_uid then
    raise exception 'cannot suspend yourself' using errcode = '42501';
  end if;

  select * into v_row
  from public.profiles
  where id = p_profile_id and deleted_at is null
  for update;

  if not found then
    raise exception 'profile not found' using errcode = 'P0001';
  end if;

  if v_row.role in ('admin', 'moderator') and not public.is_admin() then
    raise exception 'moderators cannot suspend staff accounts' using errcode = '42501';
  end if;

  if v_row.role = 'admin' then
    raise exception 'cannot suspend admin accounts' using errcode = '42501';
  end if;

  perform set_config('petze.allow_user_suspend', 'on', true);

  update public.profiles
  set suspended_at = timezone('utc', now()),
      suspend_reason = nullif(trim(coalesce(p_reason, '')), ''),
      updated_at = timezone('utc', now())
  where id = p_profile_id
  returning * into v_row;

  perform public.write_audit_log(
    'user.suspend', 'profile', p_profile_id, p_reason, '{}'::jsonb
  );

  -- TODO(Phase 5): call Edge Function admin-ban-user to set auth.users.banned_until

  return v_row;
end;
$$;

create or replace function public.restore_user(p_profile_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.profiles%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  select * into v_row
  from public.profiles
  where id = p_profile_id and deleted_at is null
  for update;

  if not found then
    raise exception 'profile not found' using errcode = 'P0001';
  end if;

  -- Moderators cannot restore staff accounts (admin only)
  if v_row.role in ('admin', 'moderator') and not public.is_admin() then
    raise exception 'moderators cannot restore staff accounts' using errcode = '42501';
  end if;

  perform set_config('petze.allow_user_suspend', 'on', true);

  update public.profiles
  set suspended_at = null,
      suspend_reason = null,
      updated_at = timezone('utc', now())
  where id = p_profile_id
  returning * into v_row;

  perform public.write_audit_log(
    'user.restore', 'profile', p_profile_id, null, '{}'::jsonb
  );

  -- TODO(Phase 5): call Edge Function admin-ban-user to clear auth.users.banned_until

  return v_row;
end;
$$;

grant execute on function public.suspend_user(uuid, text) to authenticated;
grant execute on function public.restore_user(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Customer + member RPCs: require is_active_user
-- -----------------------------------------------------------------------------

-- place_order
CREATE OR REPLACE FUNCTION public.place_order(p_address_id uuid DEFAULT NULL::uuid, p_fulfillment order_fulfillment DEFAULT 'delivery'::order_fulfillment, p_payment_method order_payment_method DEFAULT 'cash'::order_payment_method, p_promo_code text DEFAULT NULL::text, p_pet_id uuid DEFAULT NULL::uuid, p_customer_note text DEFAULT NULL::text, p_scheduled_for timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_cart public.carts%rowtype;
  v_store public.stores%rowtype;
  v_promo public.promotions%rowtype;
  v_promo_id uuid := null;
  v_promo_code text := null;
  v_addr public.addresses%rowtype;
  v_item record;
  v_product public.products%rowtype;
  v_order_id uuid;
  v_number text;
  v_subtotal int := 0;
  v_eligible_subtotal int := 0;
  v_delivery_fee int := 0;
  v_discount int := 0;
  v_service_fee int := 0;
  v_total int := 0;
  v_requires_rx boolean := false;
  v_unit int;
  v_line_total int;
  v_user_redemptions int;
  v_prior_orders int;
  v_code text;
  v_product_ids uuid[];
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  select * into v_cart
  from public.carts c
  where c.profile_id = v_uid
    and c.deleted_at is null
  for update;

  if not found or v_cart.store_id is null then
    raise exception 'cart is empty' using errcode = 'P0001';
  end if;

  -- Store: share lock only (avoid holding exclusive while locking products)
  select * into v_store
  from public.stores s
  where s.id = v_cart.store_id
  for share;

  if not found
     or v_store.deleted_at is not null
     or v_store.is_active is not true then
    raise exception 'store is not available' using errcode = 'P0001';
  end if;

  if v_store.store_type = 'kennel' then
    raise exception 'kennel stores cannot accept Order Now checkout'
      using errcode = 'P0001';
  end if;

  if v_store.open_status = 'closed' then
    raise exception 'store is closed' using errcode = 'P0001';
  end if;

  if p_fulfillment = 'delivery' then
    if p_address_id is null then
      raise exception 'delivery address required' using errcode = 'P0001';
    end if;

    select * into v_addr
    from public.addresses a
    where a.id = p_address_id
      and a.profile_id = v_uid
      and a.deleted_at is null;

    if not found then
      raise exception 'invalid delivery address' using errcode = 'P0001';
    end if;

    if v_addr.out_of_zone then
      raise exception 'address is out of delivery zone' using errcode = 'P0001';
    end if;

    v_delivery_fee := v_store.delivery_fee_amount;
  end if;

  if p_pet_id is not null then
    if not exists (
      select 1 from public.pets pet
      where pet.id = p_pet_id
        and pet.owner_id = v_uid
        and pet.deleted_at is null
    ) then
      raise exception 'invalid pet' using errcode = 'P0001';
    end if;
  end if;

  -- Lock cart lines
  perform 1
  from public.cart_items ci
  where ci.cart_id = v_cart.id
    and ci.deleted_at is null
  for update of ci;

  select coalesce(array_agg(distinct ci.product_id), '{}'::uuid[])
  into v_product_ids
  from public.cart_items ci
  where ci.cart_id = v_cart.id
    and ci.deleted_at is null;

  if coalesce(cardinality(v_product_ids), 0) = 0 then
    raise exception 'cart is empty' using errcode = 'P0001';
  end if;

  -- Deterministic product locks (id order) before pricing / stock updates
  perform 1
  from public.products p
  where p.id = any (v_product_ids)
  order by p.id
  for update;

  -- Validate, price, decrement stock
  for v_item in
    select ci.*
    from public.cart_items ci
    where ci.cart_id = v_cart.id
      and ci.deleted_at is null
    order by ci.product_id, ci.created_at
  loop
    select * into v_product
    from public.products p
    where p.id = v_item.product_id;

    if not found
       or v_product.deleted_at is not null
       or v_product.store_id <> v_store.id
       or v_product.is_available is not true
       or v_product.is_draft is true then
      raise exception 'product unavailable: %', v_item.product_id
        using errcode = 'P0001';
    end if;

    if not v_product.stock_unlimited then
      if v_product.stock_qty < v_item.qty then
        raise exception 'insufficient stock for product %', v_product.id
          using errcode = 'P0001';
      end if;

      update public.products
      set stock_qty = stock_qty - v_item.qty,
          updated_at = timezone('utc', now())
      where id = v_product.id
      returning * into v_product;
    end if;

    v_unit := public.compute_product_unit_price(
      v_product.price_amount,
      v_product.options,
      coalesce(v_item.options, '{}'::jsonb)
    );
    v_line_total := v_unit * v_item.qty;
    v_subtotal := v_subtotal + v_line_total;

    if v_product.requires_prescription then
      v_requires_rx := true;
    end if;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id,
      'category_id', v_product.category_id,
      'name_en', v_product.name_en,
      'name_ar', v_product.name_ar,
      'qty', v_item.qty,
      'unit_price_amount', v_unit,
      'line_total_amount', v_line_total,
      'currency', v_product.currency,
      'options', coalesce(v_item.options, '{}'::jsonb),
      'note', v_item.note
    ));
  end loop;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'cart is empty' using errcode = 'P0001';
  end if;

  if v_subtotal < v_store.min_order_amount then
    raise exception 'order below store minimum (% < %)',
      v_subtotal, v_store.min_order_amount
      using errcode = 'P0001';
  end if;

  -- Promo (optional): lock row, validate, compute discount
  v_code := nullif(trim(coalesce(p_promo_code, v_cart.promo_code, '')), '');

  if v_code is not null then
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
    limit 1
    for update;

    if not found then
      raise exception 'invalid promo code' using errcode = 'P0001';
    end if;

    if v_promo.starts_at is not null
       and v_promo.starts_at > timezone('utc', now()) then
      raise exception 'promo not started' using errcode = 'P0001';
    end if;

    if v_promo.ends_at is not null
       and v_promo.ends_at < timezone('utc', now()) then
      raise exception 'promo expired' using errcode = 'P0001';
    end if;

    if v_subtotal < v_promo.min_order_amount then
      raise exception 'promo min order not met' using errcode = 'P0001';
    end if;

    if v_promo.applies_to = 'stores'
       and not (v_store.id = any (v_promo.store_ids)) then
      raise exception 'promo does not apply to this store' using errcode = 'P0001';
    end if;

    if v_promo.applies_to = 'vendor_types'
       and not (v_store.store_type = any (v_promo.vendor_types)) then
      raise exception 'promo does not apply to this vendor type'
        using errcode = 'P0001';
    end if;

    if v_promo.new_customers_only then
      select count(*) into v_prior_orders
      from public.orders o
      where o.customer_id = v_uid
        and o.deleted_at is null
        and o.status <> 'cancelled';

      if v_prior_orders > 0 then
        raise exception 'promo is for new customers only' using errcode = 'P0001';
      end if;
    end if;

    if v_promo.usage_limit is not null
       and v_promo.usage_limit > 0
       and v_promo.used_count >= v_promo.usage_limit then
      raise exception 'promo usage limit reached' using errcode = 'P0001';
    end if;

    if v_promo.per_user_limit is not null and v_promo.per_user_limit > 0 then
      select count(*) into v_user_redemptions
      from public.promotion_redemptions r
      where r.promo_id = v_promo.id
        and r.profile_id = v_uid;

      if v_user_redemptions >= v_promo.per_user_limit then
        raise exception 'promo per-user limit reached' using errcode = 'P0001';
      end if;
    end if;

    -- Eligible amount for percent/fixed (products/categories → matching lines only)
    if v_promo.applies_to in ('products', 'categories') then
      select coalesce(sum((elem->>'line_total_amount')::int), 0)
      into v_eligible_subtotal
      from jsonb_array_elements(v_items) elem
      where public.promo_line_eligible(
        v_promo.applies_to,
        (elem->>'product_id')::uuid,
        nullif(elem->>'category_id', '')::uuid,
        v_promo.product_ids,
        v_promo.category_ids
      );
    else
      v_eligible_subtotal := v_subtotal;
    end if;

    case v_promo.discount_type
      when 'percent' then
        v_discount := (v_eligible_subtotal * v_promo.discount_value) / 100;
        if v_promo.max_discount_amount is not null then
          v_discount := least(v_discount, v_promo.max_discount_amount);
        end if;
      when 'fixed' then
        v_discount := least(v_promo.discount_value, v_eligible_subtotal);
      when 'free_delivery' then
        v_discount := v_delivery_fee;
        v_delivery_fee := 0;
      when 'bogo' then
        select coalesce(sum(free_units * unit_price), 0) into v_discount
        from (
          select
            (elem->>'unit_price_amount')::int as unit_price,
            ((elem->>'qty')::int / v_promo.buy_qty) * v_promo.get_qty as free_units
          from jsonb_array_elements(v_items) elem
          where public.promo_line_eligible(
            v_promo.applies_to,
            (elem->>'product_id')::uuid,
            nullif(elem->>'category_id', '')::uuid,
            v_promo.product_ids,
            v_promo.category_ids
          )
        ) x
        where free_units > 0;
      else
        v_discount := 0;
    end case;

    v_discount := greatest(0, least(v_discount, v_subtotal + v_delivery_fee));
    v_promo_id := v_promo.id;
    v_promo_code := v_promo.code;
  end if;

  v_total := greatest(
    0,
    v_subtotal + v_delivery_fee + v_service_fee - v_discount
  );

  -- Wallet sufficiency checked by apply_wallet_delta after insert (same txn → full rollback)
  v_number := 'PZ-' || lpad(nextval('public.order_number_seq')::text, 5, '0');
  v_order_id := gen_random_uuid();

  perform set_config('petze.order_status_note', 'placed', true);

  insert into public.orders (
    id,
    number,
    store_id,
    customer_id,
    status,
    fulfillment,
    payment_method,
    address_id,
    delivery_address,
    delivery_location,
    pet_id,
    requires_prescription,
    promo_id,
    promo_code,
    subtotal_amount,
    delivery_fee_amount,
    discount_amount,
    service_fee_amount,
    total_amount,
    currency,
    customer_note,
    scheduled_for,
    placed_at
  )
  values (
    v_order_id,
    v_number,
    v_store.id,
    v_uid,
    case when p_scheduled_for is not null then 'scheduled'::public.order_status
         else 'new'::public.order_status end,
    p_fulfillment,
    p_payment_method,
    case when p_fulfillment = 'delivery' then p_address_id else null end,
    case when p_fulfillment = 'delivery' then
      jsonb_build_object(
        'id', v_addr.id,
        'label', v_addr.label,
        'street', v_addr.street,
        'building', v_addr.building,
        'floor', v_addr.floor,
        'apartment', v_addr.apartment,
        'landmark', v_addr.landmark,
        'city_id', v_addr.city_id,
        'phone', v_addr.phone,
        'out_of_zone', v_addr.out_of_zone
      )
    else null end,
    case when p_fulfillment = 'delivery' then v_addr.location else null end,
    p_pet_id,
    v_requires_rx,
    v_promo_id,
    v_promo_code,
    v_subtotal,
    v_delivery_fee,
    v_discount,
    v_service_fee,
    v_total,
    v_store.currency,
    p_customer_note,
    p_scheduled_for,
    timezone('utc', now())
  );

  insert into public.order_items (
    order_id,
    product_id,
    name_en,
    name_ar,
    qty,
    unit_price_amount,
    line_total_amount,
    currency,
    options,
    note
  )
  select
    v_order_id,
    (elem->>'product_id')::uuid,
    elem->>'name_en',
    elem->>'name_ar',
    (elem->>'qty')::int,
    (elem->>'unit_price_amount')::int,
    (elem->>'line_total_amount')::int,
    coalesce(elem->>'currency', v_store.currency),
    coalesce(elem->'options', '{}'::jsonb),
    elem->>'note'
  from jsonb_array_elements(v_items) elem;

  if v_promo_id is not null then
    update public.promotions
    set used_count = used_count + 1,
        updated_at = timezone('utc', now())
    where id = v_promo_id;

    insert into public.promotion_redemptions (promo_id, profile_id, order_id)
    values (v_promo_id, v_uid, v_order_id);
  end if;

  -- Wallet debit in same transaction (apply_wallet_delta from 2e)
  if p_payment_method = 'wallet' and v_total > 0 then
    perform public.apply_wallet_delta(
      v_uid,
      -v_total,
      'payment',
      'Order payment',
      'دفع طلب',
      'order',
      v_order_id
    );
  end if;

  update public.cart_items
  set deleted_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  where cart_id = v_cart.id
    and deleted_at is null;

  update public.carts
  set store_id = null,
      promo_id = null,
      promo_code = null,
      updated_at = timezone('utc', now())
  where id = v_cart.id;

  return v_order_id;
end;
$$;

-- start_conversation
CREATE OR REPLACE FUNCTION public.start_conversation(p_listing_id uuid DEFAULT NULL::uuid, p_store_id uuid DEFAULT NULL::uuid, p_provider_id uuid DEFAULT NULL::uuid, p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS conversations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_peer uuid;
  v_cat public.chat_category := 'other';
  v_conv public.conversations%rowtype;
  v_existing uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if num_nonnulls(p_listing_id, p_store_id, p_provider_id, p_profile_id) <> 1 then
    raise exception 'pass exactly one of listing/store/provider/profile'
      using errcode = 'P0001';
  end if;

  if p_listing_id is not null then
    select l.seller_profile_id,
           case l.listing_type
             when 'adoption' then 'adoption'::public.chat_category
             when 'swap' then 'swap'::public.chat_category
             else 'sale'::public.chat_category
           end
    into v_peer, v_cat
    from public.listings l
    where l.id = p_listing_id and l.deleted_at is null;

    if v_peer is null then
      raise exception 'listing not found' using errcode = 'P0001';
    end if;

    select c.id into v_existing
    from public.conversations c
    where c.listing_id = p_listing_id
      and c.deleted_at is null
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_uid and p.deleted_at is null
      )
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_peer and p.deleted_at is null
      )
    limit 1;

  elsif p_store_id is not null then
    select s.owner_id into v_peer
    from public.stores s
    where s.id = p_store_id and s.deleted_at is null;
    if v_peer is null then
      raise exception 'store not found' using errcode = 'P0001';
    end if;
    v_cat := 'support';

    select c.id into v_existing
    from public.conversations c
    where c.store_id = p_store_id
      and c.deleted_at is null
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_uid and p.deleted_at is null
      )
    limit 1;

  elsif p_provider_id is not null then
    select sp.owner_id into v_peer
    from public.service_providers sp
    where sp.id = p_provider_id and sp.deleted_at is null;
    if v_peer is null then
      raise exception 'provider not found' using errcode = 'P0001';
    end if;
    v_cat := 'support';

    select c.id into v_existing
    from public.conversations c
    where c.provider_id = p_provider_id
      and c.deleted_at is null
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_uid and p.deleted_at is null
      )
    limit 1;

  else
    v_peer := p_profile_id;
    if v_peer is not distinct from v_uid then
      raise exception 'cannot start a conversation with yourself' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.profiles p where p.id = v_peer and p.deleted_at is null
    ) then
      raise exception 'profile not found' using errcode = 'P0001';
    end if;

    select c.id into v_existing
    from public.conversations c
    where c.listing_id is null
      and c.store_id is null
      and c.provider_id is null
      and c.deleted_at is null
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_uid and p.deleted_at is null
      )
      and exists (
        select 1 from public.conversation_participants p
        where p.conversation_id = c.id and p.profile_id = v_peer and p.deleted_at is null
      )
    limit 1;
  end if;

  if v_existing is not null then
    select * into v_conv from public.conversations where id = v_existing;
    return v_conv;
  end if;

  insert into public.conversations (listing_id, store_id, provider_id, category)
  values (p_listing_id, p_store_id, p_provider_id, v_cat)
  returning * into v_conv;

  insert into public.conversation_participants (conversation_id, profile_id)
  values (v_conv.id, v_uid)
  on conflict do nothing;

  if v_peer is distinct from v_uid then
    insert into public.conversation_participants (conversation_id, profile_id)
    values (v_conv.id, v_peer)
    on conflict do nothing;
  end if;

  return v_conv;
end;
$$;

-- send_message
CREATE OR REPLACE FUNCTION public.send_message(p_conversation_id uuid, p_message_type message_type DEFAULT 'text'::message_type, p_body text DEFAULT NULL::text, p_photo_url text DEFAULT NULL::text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_row public.messages%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.conversation_participants p
    where p.conversation_id = p_conversation_id
      and p.profile_id = v_uid
      and p.deleted_at is null
  ) then
    raise exception 'not a participant' using errcode = '42501';
  end if;

  -- Blocked if any participant flagged the other
  if exists (
    select 1
    from public.conversation_participants p
    where p.conversation_id = p_conversation_id
      and p.deleted_at is null
      and p.is_blocked = true
  ) then
    raise exception 'conversation is blocked' using errcode = '42501';
  end if;

  insert into public.messages (
    conversation_id, sender_id, message_type, body, photo_url, payload
  )
  values (
    p_conversation_id, v_uid, p_message_type, p_body, p_photo_url,
    coalesce(p_payload, '{}'::jsonb)
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- create_review
CREATE OR REPLACE FUNCTION public.create_review(p_target_type review_target_type, p_target_id uuid, p_rating integer, p_body text DEFAULT NULL::text, p_tags text[] DEFAULT '{}'::text[], p_photo_urls text[] DEFAULT '{}'::text[], p_anonymous boolean DEFAULT false, p_order_id uuid DEFAULT NULL::uuid)
 RETURNS reviews
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_row public.reviews%rowtype;
  v_order public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if p_rating < 1 or p_rating > 5 then
    raise exception 'rating must be 1–5' using errcode = 'P0001';
  end if;

  if p_target_type = 'store' then
    if p_order_id is null then
      raise exception 'store reviews require order_id' using errcode = 'P0001';
    end if;
    select * into v_order
    from public.orders o
    where o.id = p_order_id
      and o.deleted_at is null;
    if not found
       or v_order.customer_id <> v_uid
       or v_order.store_id <> p_target_id
       or v_order.status <> 'delivered' then
      raise exception 'store review requires your delivered order at that store'
        using errcode = 'P0001';
    end if;
    if public.is_store_member(p_target_id) then
      raise exception 'store members cannot review their store' using errcode = '42501';
    end if;
  elsif p_target_type = 'provider' then
    if public.is_provider_member(p_target_id) then
      raise exception 'provider members cannot review their provider'
        using errcode = '42501';
    end if;
  elsif p_target_type = 'kennel' then
    if exists (
      select 1 from public.kennels k
      where k.id = p_target_id and k.owner_id = v_uid and k.deleted_at is null
    ) then
      raise exception 'kennel owners cannot review their kennel' using errcode = '42501';
    end if;
  end if;

  perform set_config('petze.allow_review_insert', 'on', true);

  insert into public.reviews (
    target_type, target_id, author_id, order_id, rating, body,
    tags, photo_urls, is_anonymous
  )
  values (
    p_target_type, p_target_id, v_uid, p_order_id, p_rating, p_body,
    coalesce(p_tags, '{}'), coalesce(p_photo_urls, '{}'), coalesce(p_anonymous, false)
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- submit_prescription
CREATE OR REPLACE FUNCTION public.submit_prescription(p_order_id uuid, p_image_urls text[], p_pet_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_rx_id uuid;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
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

-- request_refund
CREATE OR REPLACE FUNCTION public.request_refund(p_order_id uuid, p_amount integer, p_reason text DEFAULT NULL::text, p_issue_id uuid DEFAULT NULL::uuid, p_destination refund_destination DEFAULT 'wallet'::refund_destination)
 RETURNS refunds
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_completed int;
  v_row public.refunds%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'amount must be positive' using errcode = 'P0001';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.deleted_at is null
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0001';
  end if;

  if not (
    public.is_staff()
    or public.is_store_member(v_order.store_id)
    or (v_order.customer_id = v_uid and v_order.status = 'delivered')
  ) then
    raise exception 'not allowed to request refund' using errcode = '42501';
  end if;

  if v_order.customer_id = v_uid
     and not public.is_staff()
     and not public.is_store_member(v_order.store_id)
     and v_order.status <> 'delivered' then
    raise exception 'customers may only refund delivered orders' using errcode = 'P0001';
  end if;

  select coalesce(sum(r.amount), 0) into v_completed
  from public.refunds r
  where r.order_id = p_order_id
    and r.deleted_at is null
    and r.status in ('requested', 'approved', 'completed');

  if v_completed + p_amount > v_order.total_amount then
    raise exception 'refund exceeds order total' using errcode = 'P0001';
  end if;

  if p_issue_id is not null and not exists (
    select 1 from public.order_issues i
    where i.id = p_issue_id and i.order_id = p_order_id and i.deleted_at is null
  ) then
    raise exception 'invalid order issue' using errcode = 'P0001';
  end if;

  perform set_config('petze.allow_refund_insert', 'on', true);

  insert into public.refunds (
    order_id, order_issue_id, requested_by, amount, currency,
    status, destination, reason
  )
  values (
    p_order_id, p_issue_id, v_uid, p_amount, v_order.currency,
    'requested', coalesce(p_destination, 'wallet'), p_reason
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- request_record_verification
CREATE OR REPLACE FUNCTION public.request_record_verification(p_record_id uuid, p_provider_id uuid)
 RETURNS pet_medical_history
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_row public.pet_medical_history%rowtype;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if p_provider_id is null then
    raise exception 'provider required' using errcode = 'P0001';
  end if;

  select * into v_row
  from public.pet_medical_history
  where id = p_record_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'medical record not found' using errcode = 'P0001';
  end if;

  select p.owner_id into v_owner
  from public.pets p
  where p.id = v_row.pet_id
    and p.deleted_at is null;

  if v_owner is distinct from v_uid then
    raise exception 'only pet owner can request verification' using errcode = '42501';
  end if;

  if v_row.is_verified is true then
    raise exception 'record already verified' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.service_providers sp
    where sp.id = p_provider_id
      and sp.provider_type = 'vet'
      and sp.is_verified = true
      and sp.is_active = true
      and sp.is_suspended = false
      and sp.deleted_at is null
  ) then
    raise exception 'provider must be a verified active vet' using errcode = 'P0001';
  end if;

  update public.pet_medical_history
  set requested_provider_id = p_provider_id,
      verification_requested_at = timezone('utc', now()),
      verification_reject_reason = null,
      updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

-- preview_promo
CREATE OR REPLACE FUNCTION public.preview_promo(p_code text, p_store_id uuid, p_subtotal_amount integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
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

  if not public.is_active_user() then
    return jsonb_build_object(
      'valid', false,
      'reason', 'account suspended',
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

-- transition_order_status
CREATE OR REPLACE FUNCTION public.transition_order_status(p_order_id uuid, p_to_status order_status, p_note text DEFAULT NULL::text)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_from public.order_status;
  v_is_member boolean;
  v_is_customer boolean;
  v_rx_ok boolean;
  v_allowed boolean := false;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.deleted_at is null
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0001';
  end if;

  v_from := v_order.status;

  if v_from = p_to_status then
    return v_order;
  end if;

  -- Terminal states: no transitions (refunds in 2e)
  if v_from in ('delivered', 'cancelled') then
    raise exception 'no transitions out of %', v_from using errcode = 'P0001';
  end if;

  v_is_member := public.is_store_member(v_order.store_id);
  v_is_customer := (v_order.customer_id = v_uid);

  if public.is_staff() then
    -- Staff may move along the machine, but not out of terminal (handled above)
    v_allowed := true;
  elsif v_is_member then
    v_allowed :=
      (v_from = 'new' and p_to_status in ('preparing', 'cancelled'))
      or (v_from = 'scheduled' and p_to_status in ('preparing', 'cancelled'))
      or (v_from = 'preparing' and p_to_status = 'ready')
      or (
        v_from = 'ready'
        and (
          (v_order.fulfillment = 'delivery' and p_to_status = 'out')
          or (v_order.fulfillment = 'pickup' and p_to_status = 'delivered')
        )
      )
      or (v_from = 'out' and p_to_status = 'delivered');
  elsif v_is_customer then
    v_allowed := (
      v_from in ('new', 'scheduled') and p_to_status = 'cancelled'
    );
  end if;

  if not v_allowed then
    raise exception 'status transition % → % not allowed', v_from, p_to_status
      using errcode = '42501';
  end if;

  -- Rx gate: leaving new/scheduled (except cancel) requires approved Rx
  if v_order.requires_prescription
     and v_from in ('new', 'scheduled')
     and p_to_status <> 'cancelled' then
    select exists (
      select 1
      from public.prescriptions rx
      where rx.id = v_order.prescription_id
        and rx.status = 'approved'
        and rx.deleted_at is null
    ) into v_rx_ok;

    if not coalesce(v_rx_ok, false) then
      raise exception 'prescription must be approved before progressing'
        using errcode = 'P0001';
    end if;
  end if;

  if p_to_status = 'cancelled'
     and v_is_member
     and v_from in ('new', 'scheduled')
     and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'reject_reason required when store cancels'
      using errcode = 'P0001';
  end if;

  perform set_config(
    'petze.order_status_note',
    coalesce(p_note, ''),
    true
  );

  update public.orders o
  set
    status = p_to_status,
    reject_reason = case
      when p_to_status = 'cancelled'
           and v_is_member
           and v_from in ('new', 'scheduled')
        then trim(p_note)
      else o.reject_reason
    end,
    accepted_at = case
      when p_to_status = 'preparing' and o.accepted_at is null
        then timezone('utc', now())
      else o.accepted_at
    end,
    ready_at = case
      when p_to_status = 'ready' and o.ready_at is null
        then timezone('utc', now())
      else o.ready_at
    end,
    out_at = case
      when p_to_status = 'out' and o.out_at is null
        then timezone('utc', now())
      else o.out_at
    end,
    delivered_at = case
      when p_to_status = 'delivered' and o.delivered_at is null
        then timezone('utc', now())
      else o.delivered_at
    end,
    cancelled_at = case
      when p_to_status = 'cancelled' and o.cancelled_at is null
        then timezone('utc', now())
      else o.cancelled_at
    end,
    updated_at = timezone('utc', now())
  where o.id = p_order_id
  returning * into v_order;

  if p_to_status = 'cancelled' then
    perform public.restore_order_stock(p_order_id);

    -- Auto-refund wallet-paid orders (apply_wallet_delta from 2e)
    if v_order.payment_method = 'wallet' and v_order.total_amount > 0 then
      perform public.apply_wallet_delta(
        v_order.customer_id,
        v_order.total_amount,
        'refund',
        'Order cancelled · wallet refund',
        'إلغاء طلب · استرداد المحفظة',
        'order',
        v_order.id
      );
    end if;

    if public.is_staff() then
      perform public.write_audit_log(
        'order.cancel',
        'order',
        p_order_id,
        p_note,
        jsonb_build_object('from', v_from, 'to', p_to_status)
      );
    end if;
  elsif public.is_staff() then
    perform public.write_audit_log(
      'order.transition',
      'order',
      p_order_id,
      p_note,
      jsonb_build_object('from', v_from, 'to', p_to_status)
    );
  end if;

  return v_order;
end;
$$;

-- request_payout
CREATE OR REPLACE FUNCTION public.request_payout(p_store_id uuid, p_period_start date, p_period_end date)
 RETURNS payouts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_payout_id uuid := gen_random_uuid();
  v_row public.payouts%rowtype;
  v_commission numeric;
  v_online_gross int := 0;
  v_cash_gross int := 0;
  v_online_refunds int := 0;
  v_count int := 0;
  v_online_comm int;
  v_cash_comm int;
  v_comm_amt int;
  v_net int;
  v_status public.payout_status;
  v_order_ids uuid[] := '{}';
  v_online_ids uuid[] := '{}';
  r record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if not public.is_store_member(
    p_store_id,
    array['owner', 'manager']::public.store_member_role[]
  ) and not public.is_staff() then
    raise exception 'owner/manager only' using errcode = '42501';
  end if;

  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'invalid period' using errcode = 'P0001';
  end if;

  v_commission := public.store_commission_percent(p_store_id);

  for r in
    select o.id, o.total_amount, o.payment_method
    from public.orders o
    where o.store_id = p_store_id
      and o.deleted_at is null
      and o.status = 'delivered'
      and o.delivered_at::date >= p_period_start
      and o.delivered_at::date <= p_period_end
      and not exists (
        select 1
        from public.payout_orders po
        join public.payouts p on p.id = po.payout_id
        where po.order_id = o.id
          and p.deleted_at is null
          and p.status <> 'rejected'
      )
    order by o.id
    for update of o
  loop
    v_order_ids := array_append(v_order_ids, r.id);
    v_count := v_count + 1;
    if r.payment_method = 'cash' then
      v_cash_gross := v_cash_gross + r.total_amount;
    else
      -- card / wallet (platform-collected)
      v_online_gross := v_online_gross + r.total_amount;
      v_online_ids := array_append(v_online_ids, r.id);
    end if;
  end loop;

  if v_count = 0 then
    raise exception 'no eligible delivered orders in period' using errcode = 'P0001';
  end if;

  -- Refunds only reduce online (platform-held) net
  select coalesce(sum(rf.amount), 0) into v_online_refunds
  from public.refunds rf
  where rf.status = 'completed'
    and rf.deleted_at is null
    and rf.order_id = any (v_online_ids);

  v_online_comm := floor(v_online_gross * v_commission / 100.0)::int;
  v_cash_comm := floor(v_cash_gross * v_commission / 100.0)::int;
  v_comm_amt := v_online_comm + v_cash_comm;

  -- Online: platform pays vendor (gross − commission − refunds)
  -- Cash: vendor already holds cash → owes platform commission only (−commission)
  v_net := (v_online_gross - v_online_comm - v_online_refunds) + (-v_cash_comm);

  v_status := case
    when v_net < 0 then 'vendor_owes'::public.payout_status
    else 'requested'::public.payout_status
  end;

  perform set_config('petze.allow_payout_amounts', 'on', true);

  insert into public.payouts (
    id, store_id, status, period_start, period_end, period_label,
    orders_count, gross_amount, commission_amount, refunds_amount, net_amount,
    online_gross, cash_gross, cash_commission_owed,
    requested_by
  )
  values (
    v_payout_id, p_store_id, v_status, p_period_start, p_period_end,
    format('%s – %s', p_period_start, p_period_end),
    v_count, v_online_gross + v_cash_gross, v_comm_amt, v_online_refunds, v_net,
    v_online_gross, v_cash_gross, v_cash_comm,
    v_uid
  )
  returning * into v_row;

  insert into public.payout_orders (payout_id, order_id)
  select v_payout_id, unnest(v_order_ids);

  return v_row;
end;
$$;

-- review_prescription
CREATE OR REPLACE FUNCTION public.review_prescription(p_prescription_id uuid, p_status prescription_status, p_reason text DEFAULT NULL::text)
 RETURNS prescriptions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_rx public.prescriptions%rowtype;
  v_pharmacist_id uuid;
  v_is_staff boolean := public.is_staff();
  v_is_owner_manager boolean;
  v_today date := (timezone('utc', now()))::date;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if p_status not in ('approved', 'rejected') then
    raise exception 'status must be approved or rejected' using errcode = 'P0001';
  end if;

  if p_status = 'rejected' and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reject reason required' using errcode = 'P0001';
  end if;

  select * into v_rx
  from public.prescriptions
  where id = p_prescription_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'prescription not found' using errcode = 'P0001';
  end if;

  if v_rx.status is distinct from 'pending' then
    raise exception 'prescription already reviewed (%)' , v_rx.status
      using errcode = 'P0001';
  end if;

  -- Caller's own verified, unexpired pharmacists row for this store (if any).
  select ph.id into v_pharmacist_id
  from public.pharmacists ph
  where ph.store_id = v_rx.store_id
    and ph.profile_id = v_uid
    and ph.is_license_verified = true
    and ph.license_expires_on is not null
    and ph.license_expires_on >= v_today
    and ph.deleted_at is null
  order by ph.is_on_shift desc, ph.created_at asc
  limit 1;

  v_is_owner_manager := public.is_store_member(
    v_rx.store_id,
    array['owner', 'manager']::public.store_member_role[]
  );

  if p_status = 'approved' then
    if v_pharmacist_id is null then
      raise exception 'only a verified licensed pharmacist can approve'
        using errcode = '42501';
    end if;
  else
    -- reject: verified pharmacist, owner, manager, or staff
    if not (
      v_is_staff
      or v_is_owner_manager
      or v_pharmacist_id is not null
    ) then
      raise exception 'prescription reject requires verified pharmacist, owner, manager, or staff'
        using errcode = '42501';
    end if;
  end if;

  update public.prescriptions
  set
    status = p_status,
    reject_reason = case when p_status = 'rejected' then trim(p_reason) else null end,
    request_info = case when p_status = 'approved' then null else request_info end,
    reviewed_by_pharmacist_id = v_pharmacist_id,
    reviewed_at = timezone('utc', now()),
    review_log = coalesce(review_log, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object(
        'at', timezone('utc', now()),
        'by', v_uid,
        'pharmacist_id', v_pharmacist_id,
        'status', p_status,
        'reason', nullif(trim(coalesce(p_reason, '')), '')
      )
    ),
    updated_at = timezone('utc', now())
  where id = v_rx.id
  returning * into v_rx;

  if p_status = 'approved' and v_rx.reviewed_by_pharmacist_id is null then
    raise exception 'reviewed_by_pharmacist_id required on approve' using errcode = 'P0001';
  end if;

  return v_rx;
end;
$$;

-- verify_medical_record
CREATE OR REPLACE FUNCTION public.verify_medical_record(p_record_id uuid, p_expected_updated_at timestamp with time zone)
 RETURNS pet_medical_history
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public, extensions
AS $$
declare
  v_uid uuid := auth.uid();
  v_row public.pet_medical_history%rowtype;
  v_role public.provider_member_role;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;


  if not public.is_active_user() then
    raise exception 'account suspended' using errcode = '42501';
  end if;

  if p_expected_updated_at is null then
    raise exception 'expected updated_at required' using errcode = 'P0001';
  end if;

  select * into v_row
  from public.pet_medical_history
  where id = p_record_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'medical record not found' using errcode = 'P0001';
  end if;

  if v_row.updated_at is distinct from p_expected_updated_at then
    raise exception 'record changed — reload' using errcode = 'P0001';
  end if;

  if v_row.is_verified is true then
    return v_row;
  end if;

  if v_row.requested_provider_id is null then
    raise exception 'no verification requested for this record' using errcode = 'P0001';
  end if;

  select pm.member_role into v_role
  from public.provider_members pm
  where pm.provider_id = v_row.requested_provider_id
    and pm.profile_id = v_uid
    and pm.deleted_at is null;

  if v_role is null or v_role not in ('owner', 'manager', 'vet') then
    raise exception 'verify_medical_record requires owner/manager/vet of requested provider'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.service_providers sp
    where sp.id = v_row.requested_provider_id
      and sp.provider_type = 'vet'
      and sp.is_verified = true
      and sp.is_active = true
      and sp.is_suspended = false
      and sp.deleted_at is null
  ) then
    raise exception 'requested provider is not a verified active vet' using errcode = 'P0001';
  end if;

  update public.pet_medical_history
  set is_verified = true,
      verified_by_provider_id = v_row.requested_provider_id,
      verification_reject_reason = null,
      updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;


-- -----------------------------------------------------------------------------
-- 5. RLS: INSERT/UPDATE with check requires is_active_user (staff bypass)
-- -----------------------------------------------------------------------------

drop policy if exists listings_insert_own on public.listings;
create policy listings_insert_own on public.listings
  for insert to authenticated
  with check (
    public.is_staff()
    or (seller_profile_id = auth.uid() and public.is_active_user())
  );

drop policy if exists listings_update_own on public.listings;
create policy listings_update_own on public.listings
  for update to authenticated
  using (seller_profile_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (seller_profile_id = auth.uid() and public.is_active_user())
  );

drop policy if exists listing_images_via_listing on public.listing_images;
create policy listing_images_via_listing on public.listing_images
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.listings l
      where l.id = listing_id
        and (l.seller_profile_id = auth.uid() or l.status = 'available')
    )
  )
  with check (
    public.is_staff()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.listings l
        where l.id = listing_id and l.seller_profile_id = auth.uid()
      )
    )
  );

drop policy if exists lost_found_posts_insert on public.lost_found_posts;
create policy lost_found_posts_insert on public.lost_found_posts
  for insert to authenticated
  with check (
    public.is_staff()
    or (poster_id = auth.uid() and public.is_active_user())
  );

drop policy if exists lost_found_posts_update on public.lost_found_posts;
create policy lost_found_posts_update on public.lost_found_posts
  for update to authenticated
  using (poster_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (poster_id = auth.uid() and public.is_active_user())
  );

drop policy if exists lost_found_sightings_insert on public.lost_found_sightings;
create policy lost_found_sightings_insert on public.lost_found_sightings
  for insert to authenticated
  with check (
    public.is_staff()
    or (reporter_id = auth.uid() and public.is_active_user())
  );

drop policy if exists lost_found_sightings_update on public.lost_found_sightings;
create policy lost_found_sightings_update on public.lost_found_sightings
  for update to authenticated
  using (reporter_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (reporter_id = auth.uid() and public.is_active_user())
  );

drop policy if exists stray_reports_insert on public.stray_reports;
create policy stray_reports_insert on public.stray_reports
  for insert to authenticated
  with check (
    public.is_staff()
    or (reporter_id = auth.uid() and public.is_active_user())
  );

drop policy if exists stray_reports_update on public.stray_reports;
create policy stray_reports_update on public.stray_reports
  for update to authenticated
  using (
    public.is_staff()
    or reporter_id = auth.uid()
    or (partner_id is not null and public.is_sos_partner_member(partner_id))
  )
  with check (
    public.is_staff()
    or (
      public.is_active_user()
      and (
        reporter_id = auth.uid()
        or (partner_id is not null and public.is_sos_partner_member(partner_id))
      )
    )
  );

drop policy if exists adoption_applications_insert on public.adoption_applications;
create policy adoption_applications_insert on public.adoption_applications
  for insert to authenticated
  with check (applicant_id = auth.uid() and public.is_active_user());

drop policy if exists adoption_applications_update on public.adoption_applications;
create policy adoption_applications_update on public.adoption_applications
  for update to authenticated
  using (
    public.is_staff()
    or public.is_provider_member(provider_id)
    or applicant_id = auth.uid()
  )
  with check (
    public.is_staff()
    or public.is_provider_member(provider_id)
    or (applicant_id = auth.uid() and public.is_active_user())
  );

drop policy if exists pets_own on public.pets;
create policy pets_own on public.pets
  for all to authenticated
  using (owner_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (owner_id = auth.uid() and public.is_active_user())
  );

drop policy if exists favorites_own on public.favorites;
create policy favorites_own on public.favorites
  for all to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (
    public.is_staff()
    or (profile_id = auth.uid() and public.is_active_user())
  );

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports
  for insert to authenticated
  with check (
    public.is_staff()
    or (reporter_id = auth.uid() and public.is_active_user())
  );
