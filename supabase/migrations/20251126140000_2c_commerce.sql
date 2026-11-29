-- =============================================================================
-- Phase 2c — Order Now commerce
-- stores, products/menu, carts, orders, pharmacy, promotions
-- Checkout/status via security definer RPCs only.
-- RLS (2f): DENY direct INSERT/UPDATE on orders, order_items,
-- order_status_history for non-staff (clients use place_order /
-- transition_order_status). Seed: 2g.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.store_type as enum (
  'pet_store',
  'pet_kitchen',
  'pharmacy',
  'kennel' -- vendor kennel shop (marketplace-linked; not Order Now)
);

create type public.store_open_status as enum ('open', 'busy', 'closed');

create type public.store_member_role as enum (
  'owner',
  'manager',
  'staff',
  'pharmacist'
);

create type public.product_pet_type as enum ('dog', 'cat', 'bird', 'other', 'both');

create type public.product_life_stage as enum ('puppy', 'adult', 'senior', 'all');

create type public.order_fulfillment as enum ('delivery', 'pickup');

create type public.order_payment_method as enum ('cash', 'card', 'wallet');

-- Vendor panel is source of truth (maps to customer labels in services)
create type public.order_status as enum (
  'new',
  'preparing',
  'ready',
  'out',          -- out for delivery
  'delivered',
  'scheduled',
  'cancelled'
);

create type public.order_issue_type as enum (
  'missing',
  'wrong',
  'damaged',
  'late',
  'refund',
  'other'
);

create type public.order_issue_status as enum (
  'new',
  'in_review',
  'resolved',
  'refunded'
);

create type public.prescription_status as enum (
  'pending',
  'approved',
  'rejected'
);

create type public.promo_discount_type as enum (
  'percent',
  'fixed',
  'free_delivery',
  'bogo'
);

create type public.promo_scope as enum (
  'platform',
  'store'
);

create type public.promo_applies_to as enum (
  'all',
  'stores',
  'vendor_types',
  'categories',
  'products'
);

-- Order display numbers: PZ-10000, PZ-10001, …
create sequence public.order_number_seq as bigint start with 10000 increment by 1;

-- -----------------------------------------------------------------------------
-- Stores
-- -----------------------------------------------------------------------------

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  slug text unique, -- seed parity: paws-kitchen, pet-mart, nile-pharmacy
  owner_id uuid not null references public.profiles (id),
  store_type public.store_type not null,
  name_en text not null,
  name_ar text,
  specialty_en text,
  specialty_ar text,
  cover_url text,
  logo_url text,
  is_verified boolean not null default false,
  open_status public.store_open_status not null default 'closed',
  city_id uuid references public.cities (id),
  address_line text,
  location geography(point, 4326),
  phone text,
  -- Fees in minor units (piastres)
  delivery_fee_amount int not null default 0 check (delivery_fee_amount >= 0),
  min_order_amount int not null default 0 check (min_order_amount >= 0),
  currency char(3) not null default 'EGP',
  eta_min_minutes int,
  eta_max_minutes int,
  -- [{ "day": "mon", "open": "10:00", "close": "23:00", "closed": false }]
  hours jsonb not null default '[]'::jsonb,
  offers text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index stores_owner_id_idx on public.stores (owner_id);
create index stores_type_idx on public.stores (store_type);
create index stores_city_id_idx on public.stores (city_id);
create index stores_location_gix on public.stores using gist (location);
create index stores_slug_idx on public.stores (slug);

create trigger stores_set_updated_at
  before update on public.stores
  for each row execute function public.set_updated_at();

create or replace function public.protect_store_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'stores.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
  elsif new.is_verified is distinct from old.is_verified and not public.is_staff() then
    raise exception 'stores.is_verified can only be changed by staff'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger stores_protect_trust_columns
  before insert or update on public.stores
  for each row execute function public.protect_store_trust_columns();

-- Complete 2b TODO: kennels.store_id → stores
alter table public.kennels
  add constraint kennels_store_id_fkey
  foreign key (store_id) references public.stores (id);

-- -----------------------------------------------------------------------------
-- Store members
-- -----------------------------------------------------------------------------

create table public.store_members (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  member_role public.store_member_role not null default 'staff',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (store_id, profile_id)
);

create index store_members_profile_id_idx on public.store_members (profile_id);
create index store_members_store_role_idx
  on public.store_members (store_id, member_role)
  where deleted_at is null;

create trigger store_members_set_updated_at
  before update on public.store_members
  for each row execute function public.set_updated_at();

-- Auto-insert owner membership when a store is created
create or replace function public.stores_insert_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.store_members (store_id, profile_id, member_role)
  values (new.id, new.owner_id, 'owner')
  on conflict (store_id, profile_id) do update
    set member_role = 'owner',
        deleted_at = null,
        updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger stores_insert_owner_member
  after insert on public.stores
  for each row execute function public.stores_insert_owner_member();

-- Keep owner membership in sync if owner_id changes
create or replace function public.stores_sync_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    insert into public.store_members (store_id, profile_id, member_role)
    values (new.id, new.owner_id, 'owner')
    on conflict (store_id, profile_id) do update
      set member_role = 'owner',
          deleted_at = null,
          updated_at = timezone('utc', now());
  end if;
  return new;
end;
$$;

create trigger stores_sync_owner_member
  after update of owner_id on public.stores
  for each row execute function public.stores_sync_owner_member();

create or replace function public.is_store_member(
  p_store_id uuid,
  p_roles public.store_member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.store_members sm
    where sm.store_id = p_store_id
      and sm.profile_id = auth.uid()
      and sm.deleted_at is null
      and (
        p_roles is null
        or sm.member_role = any (p_roles)
      )
  );
$$;

comment on function public.is_store_member(uuid, public.store_member_role[]) is
  'True if auth.uid() is an active member of the store; optional role filter.';

-- -----------------------------------------------------------------------------
-- Menu / catalog
-- -----------------------------------------------------------------------------

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  slug text,
  name_en text not null,
  name_ar text,
  sort_order int not null default 0,
  layout text not null default 'cards', -- cards | list (UI)
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (store_id, slug)
);

create index product_categories_store_id_idx
  on public.product_categories (store_id, sort_order);

create trigger product_categories_set_updated_at
  before update on public.product_categories
  for each row execute function public.set_updated_at();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid references public.product_categories (id),
  slug text,
  sku text,
  name_en text not null,
  name_ar text,
  description_en text,
  description_ar text,
  -- Base price in minor units (authoritative at checkout)
  price_amount int not null default 0 check (price_amount >= 0),
  compare_at_amount int check (compare_at_amount is null or compare_at_amount >= 0),
  currency char(3) not null default 'EGP',
  image_url text,
  photo_urls text[] not null default '{}',
  tags text[] not null default '{}',
  pet_type public.product_pet_type not null default 'both',
  life_stage public.product_life_stage not null default 'all',
  allergens text[] not null default '{}',
  calories int,
  prep_minutes int,
  -- Option schema with price deltas (minor units), e.g.
  -- {"groups":[{"key":"weight","required":true,"choices":[
  --   {"key":"500g","price_delta_amount":0},
  --   {"key":"1kg","price_delta_amount":15000}]}]}
  -- Selected cart/order options: {"weight":"1kg"}
  options jsonb not null default '{}'::jsonb,
  ingredients_en text,
  ingredients_ar text,
  nutrition_en text,
  nutrition_ar text,
  -- Inventory (pharmacy also uses pharmacy_batches for FEFO)
  stock_unlimited boolean not null default false,
  stock_qty int not null default 0 check (stock_qty >= 0),
  low_stock_at int not null default 0 check (low_stock_at >= 0),
  stock_unit text not null default 'pcs',
  requires_prescription boolean not null default false,
  is_available boolean not null default true,
  is_bestseller boolean not null default false,
  is_draft boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (store_id, slug)
);

create index products_store_id_idx on public.products (store_id);
create index products_category_id_idx on public.products (category_id);
create index products_store_available_idx
  on public.products (store_id)
  where is_available = true and is_draft = false and deleted_at is null;
create index products_sku_idx on public.products (store_id, sku);

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Promotions
-- -----------------------------------------------------------------------------

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  scope public.promo_scope not null default 'store',
  store_id uuid references public.stores (id) on delete cascade,
  code text not null default '', -- empty allowed for auto offers
  name_en text,
  name_ar text,
  offer_label_en text,
  offer_label_ar text,
  discount_type public.promo_discount_type not null,
  -- percent: 1–100; fixed: minor units; free_delivery: 0; bogo: get qty
  discount_value int not null default 0 check (discount_value >= 0),
  buy_qty int check (buy_qty is null or buy_qty > 0),
  get_qty int check (get_qty is null or get_qty > 0),
  max_discount_amount int check (max_discount_amount is null or max_discount_amount >= 0),
  min_order_amount int not null default 0 check (min_order_amount >= 0),
  currency char(3) not null default 'EGP',
  applies_to public.promo_applies_to not null default 'all',
  store_ids uuid[] not null default '{}',
  vendor_types public.store_type[] not null default '{}',
  category_ids uuid[] not null default '{}',
  product_ids uuid[] not null default '{}',
  new_customers_only boolean not null default false,
  usage_limit int, -- null or 0 = unlimited
  used_count int not null default 0 check (used_count >= 0),
  per_user_limit int,
  starts_at timestamptz,
  ends_at timestamptz,
  is_enabled boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  check (
    (scope = 'store' and store_id is not null)
    or (scope = 'platform' and store_id is null)
  ),
  check (
    discount_type <> 'percent'
    or (discount_value >= 1 and discount_value <= 100)
  ),
  check (
    discount_type <> 'bogo'
    or (buy_qty is not null and get_qty is not null)
  )
);

create unique index promotions_platform_code_uidx
  on public.promotions (lower(code))
  where scope = 'platform' and deleted_at is null and code <> '';

create unique index promotions_store_code_uidx
  on public.promotions (store_id, lower(code))
  where scope = 'store' and deleted_at is null and code <> '';

create index promotions_store_id_idx on public.promotions (store_id);
create index promotions_enabled_idx
  on public.promotions (scope, is_enabled)
  where deleted_at is null;

create trigger promotions_set_updated_at
  before update on public.promotions
  for each row execute function public.set_updated_at();

create table public.promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.promotions (id),
  profile_id uuid not null references public.profiles (id),
  order_id uuid not null, -- FK added after orders
  created_at timestamptz not null default timezone('utc', now()),
  unique (promo_id, order_id)
);

create index promotion_redemptions_profile_id_idx
  on public.promotion_redemptions (promo_id, profile_id);
create index promotion_redemptions_order_id_idx
  on public.promotion_redemptions (order_id);

-- -----------------------------------------------------------------------------
-- Carts (one active cart per customer)
-- -----------------------------------------------------------------------------

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  store_id uuid references public.stores (id),
  promo_id uuid references public.promotions (id),
  promo_code text,
  currency char(3) not null default 'EGP',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create unique index carts_one_per_profile_uidx
  on public.carts (profile_id)
  where deleted_at is null;

create index carts_store_id_idx on public.carts (store_id);

create trigger carts_set_updated_at
  before update on public.carts
  for each row execute function public.set_updated_at();

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id),
  qty int not null check (qty > 0),
  -- Selected options snapshot (portion, weight, protein, …)
  -- unit_price_amount is UI hint only — place_order recomputes from products
  options jsonb not null default '{}'::jsonb,
  unit_price_amount int not null default 0 check (unit_price_amount >= 0),
  currency char(3) not null default 'EGP',
  note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index cart_items_cart_id_idx on public.cart_items (cart_id);
create index cart_items_product_id_idx on public.cart_items (product_id);

create trigger cart_items_set_updated_at
  before update on public.cart_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Orders
-- -----------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null, -- PZ-xxxxx from order_number_seq
  store_id uuid not null references public.stores (id),
  customer_id uuid not null references public.profiles (id),
  status public.order_status not null default 'new',
  fulfillment public.order_fulfillment not null default 'delivery',
  payment_method public.order_payment_method not null default 'cash',
  address_id uuid references public.addresses (id),
  delivery_address jsonb,
  delivery_location geography(point, 4326),
  pet_id uuid references public.pets (id),
  prescription_id uuid, -- FK added after prescriptions
  requires_prescription boolean not null default false,
  promo_id uuid references public.promotions (id),
  promo_code text,
  subtotal_amount int not null default 0 check (subtotal_amount >= 0),
  delivery_fee_amount int not null default 0 check (delivery_fee_amount >= 0),
  discount_amount int not null default 0 check (discount_amount >= 0),
  service_fee_amount int not null default 0 check (service_fee_amount >= 0),
  total_amount int not null default 0 check (total_amount >= 0),
  currency char(3) not null default 'EGP',
  customer_note text,
  reject_reason text,
  prep_minutes int,
  scheduled_for timestamptz,
  placed_at timestamptz not null default timezone('utc', now()),
  accepted_at timestamptz,
  ready_at timestamptz,
  out_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create unique index orders_number_uidx
  on public.orders (number)
  where deleted_at is null;

create index orders_store_id_idx on public.orders (store_id);
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_status_idx on public.orders (status);
create index orders_store_status_idx on public.orders (store_id, status);
create index orders_placed_at_idx on public.orders (placed_at desc);
create index orders_delivery_location_gix on public.orders using gist (delivery_location);
create index orders_requires_rx_idx
  on public.orders (store_id)
  where requires_prescription = true and status = 'new';

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.promotion_redemptions
  add constraint promotion_redemptions_order_id_fkey
  foreign key (order_id) references public.orders (id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id),
  name_en text not null,
  name_ar text,
  qty int not null check (qty > 0),
  unit_price_amount int not null check (unit_price_amount >= 0),
  line_total_amount int not null check (line_total_amount >= 0),
  currency char(3) not null default 'EGP',
  options jsonb not null default '{}'::jsonb,
  note text,
  is_unavailable boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);

create trigger order_items_set_updated_at
  before update on public.order_items
  for each row execute function public.set_updated_at();

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid references public.profiles (id),
  note text,
  created_at timestamptz not null default timezone('utc', now())
);

create index order_status_history_order_id_idx
  on public.order_status_history (order_id, created_at desc);

-- Append-only status log; note from session var petze.order_status_note
create or replace function public.log_order_status_change()
returns trigger
language plpgsql
as $$
declare
  v_note text;
begin
  begin
    v_note := nullif(current_setting('petze.order_status_note', true), '');
  exception
    when others then
      v_note := null;
  end;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.order_status_history (
      order_id, from_status, to_status, changed_by, note
    )
    values (new.id, old.status, new.status, auth.uid(), v_note);
  elsif tg_op = 'INSERT' then
    insert into public.order_status_history (
      order_id, from_status, to_status, changed_by, note
    )
    values (new.id, null, new.status, auth.uid(), v_note);
  end if;
  return new;
end;
$$;

create trigger orders_log_status_change
  after insert or update of status on public.orders
  for each row execute function public.log_order_status_change();

create table public.delivery_tracking (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  rider_name text,
  rider_phone text,
  status_note text,
  eta_minutes int,
  location geography(point, 4326),
  updated_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index delivery_tracking_location_gix
  on public.delivery_tracking using gist (location);

create trigger delivery_tracking_set_updated_at
  before update on public.delivery_tracking
  for each row execute function public.set_updated_at();

create table public.order_issues (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  order_id uuid not null references public.orders (id) on delete cascade,
  customer_id uuid not null references public.profiles (id),
  issue_type public.order_issue_type not null default 'other',
  status public.order_issue_status not null default 'new',
  reference text,
  note text,
  want text,
  photo_urls text[] not null default '{}',
  is_escalated boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index order_issues_store_id_idx on public.order_issues (store_id);
create index order_issues_order_id_idx on public.order_issues (order_id);
create index order_issues_status_idx on public.order_issues (status);
create index order_issues_customer_id_idx on public.order_issues (customer_id);

create trigger order_issues_set_updated_at
  before update on public.order_issues
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Pharmacy
-- -----------------------------------------------------------------------------

create table public.pharmacists (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  profile_id uuid references public.profiles (id),
  name text not null,
  license_number text,
  license_expires_on date,
  is_license_verified boolean not null default false,
  is_on_shift boolean not null default false,
  phone text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pharmacists_store_id_idx on public.pharmacists (store_id);
create index pharmacists_on_shift_idx
  on public.pharmacists (store_id)
  where is_on_shift = true and deleted_at is null;

create trigger pharmacists_set_updated_at
  before update on public.pharmacists
  for each row execute function public.set_updated_at();

create or replace function public.protect_pharmacist_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_license_verified is true and not public.is_staff() then
      raise exception 'pharmacists.is_license_verified can only be set by staff'
        using errcode = '42501';
    end if;
  elsif new.is_license_verified is distinct from old.is_license_verified
     and not public.is_staff() then
    raise exception 'pharmacists.is_license_verified can only be changed by staff'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger pharmacists_protect_trust_columns
  before insert or update on public.pharmacists
  for each row execute function public.protect_pharmacist_trust_columns();

-- Derived license_status: valid | expiring (<=30d) | expired | unknown
create or replace view public.pharmacists_with_license_status
with (security_invoker = true)
as
select
  p.*,
  case
    when p.license_expires_on is null then 'unknown'
    when p.license_expires_on < current_date then 'expired'
    when p.license_expires_on <= (current_date + 30) then 'expiring'
    else 'valid'
  end as license_status
from public.pharmacists p;

create table public.pharmacy_batches (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  batch_code text,
  qty int not null check (qty >= 0),
  expires_on date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pharmacy_batches_store_product_idx
  on public.pharmacy_batches (store_id, product_id);
create index pharmacy_batches_expires_on_idx
  on public.pharmacy_batches (expires_on)
  where deleted_at is null;

create trigger pharmacy_batches_set_updated_at
  before update on public.pharmacy_batches
  for each row execute function public.set_updated_at();

create or replace view public.pharmacy_batches_with_expiry
with (security_invoker = true)
as
select
  b.*,
  (b.expires_on is not null and b.expires_on < current_date) as is_expired
from public.pharmacy_batches b;

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  order_id uuid references public.orders (id),
  customer_id uuid not null references public.profiles (id),
  pet_id uuid references public.pets (id),
  status public.prescription_status not null default 'pending',
  image_urls text[] not null default '{}',
  -- [{ "product_id": "...", "name": "...", "qty": 1, "requires_rx": true }]
  items jsonb not null default '[]'::jsonb,
  vet_name text,
  vet_clinic text,
  notes text,
  request_info text,
  reject_reason text,
  reviewed_by_pharmacist_id uuid references public.pharmacists (id),
  checklist jsonb not null default '{}'::jsonb,
  review_log jsonb not null default '[]'::jsonb,
  sla_due_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index prescriptions_store_id_idx on public.prescriptions (store_id);
create index prescriptions_order_id_idx on public.prescriptions (order_id);
create index prescriptions_status_idx on public.prescriptions (status);
create index prescriptions_customer_id_idx on public.prescriptions (customer_id);

create trigger prescriptions_set_updated_at
  before update on public.prescriptions
  for each row execute function public.set_updated_at();

alter table public.orders
  add constraint orders_prescription_id_fkey
  foreign key (prescription_id) references public.prescriptions (id);

-- -----------------------------------------------------------------------------
-- Pricing / stock helpers
-- -----------------------------------------------------------------------------

-- Validate selected options against products.options schema; return unit price
-- (base + deltas). Selected shape: {"group_key":"choice_key", ...}
create or replace function public.compute_product_unit_price(
  p_base_amount int,
  p_options_schema jsonb,
  p_selected jsonb
)
returns int
language plpgsql
immutable
as $$
declare
  v_selected jsonb := coalesce(p_selected, '{}'::jsonb);
  v_schema jsonb := coalesce(p_options_schema, '{}'::jsonb);
  v_groups jsonb;
  v_group jsonb;
  v_choices jsonb;
  v_choice jsonb;
  v_group_key text;
  v_selected_key text;
  v_required boolean;
  v_found boolean;
  v_delta int := 0;
  v_sel_key text;
begin
  if jsonb_typeof(v_selected) <> 'object' then
    raise exception 'selected options must be a JSON object' using errcode = 'P0001';
  end if;

  v_groups := coalesce(v_schema->'groups', '[]'::jsonb);

  -- Reject unknown selected group keys
  for v_sel_key in
    select jsonb_object_keys(v_selected)
  loop
    if not exists (
      select 1
      from jsonb_array_elements(v_groups) g
      where g->>'key' = v_sel_key
    ) then
      raise exception 'unknown option group: %', v_sel_key using errcode = 'P0001';
    end if;
  end loop;

  for v_group in
    select value from jsonb_array_elements(v_groups)
  loop
    v_group_key := v_group->>'key';
    v_required := coalesce((v_group->>'required')::boolean, false);
    v_selected_key := v_selected->>v_group_key;

    if v_selected_key is null or v_selected_key = '' then
      if v_required then
        raise exception 'required option missing: %', v_group_key
          using errcode = 'P0001';
      end if;
      continue;
    end if;

    v_choices := coalesce(v_group->'choices', '[]'::jsonb);
    v_found := false;

    for v_choice in
      select value from jsonb_array_elements(v_choices)
    loop
      if v_choice->>'key' = v_selected_key then
        v_found := true;
        v_delta := v_delta
          + coalesce((v_choice->>'price_delta_amount')::int, 0);
        exit;
      end if;
    end loop;

    if not v_found then
      raise exception 'unknown option %=%', v_group_key, v_selected_key
        using errcode = 'P0001';
    end if;
  end loop;

  return greatest(0, coalesce(p_base_amount, 0) + v_delta);
end;
$$;

-- True when a checkout line is eligible for a products/categories promo
create or replace function public.promo_line_eligible(
  p_applies_to public.promo_applies_to,
  p_product_id uuid,
  p_category_id uuid,
  p_product_ids uuid[],
  p_category_ids uuid[]
)
returns boolean
language sql
immutable
as $$
  select case p_applies_to
    when 'products' then p_product_id = any (coalesce(p_product_ids, '{}'::uuid[]))
    when 'categories' then
      p_category_id is not null
      and p_category_id = any (coalesce(p_category_ids, '{}'::uuid[]))
    else true -- all / stores / vendor_types: full basket (filtered earlier)
  end;
$$;

create or replace function public.restore_order_stock(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
begin
  for r in
    select oi.product_id, sum(oi.qty)::int as qty
    from public.order_items oi
    where oi.order_id = p_order_id
      and oi.deleted_at is null
      and oi.product_id is not null
    group by oi.product_id
    order by oi.product_id
  loop
    update public.products p
    set stock_qty = p.stock_qty + r.qty,
        updated_at = timezone('utc', now())
    where p.id = r.product_id
      and p.stock_unlimited = false;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- place_order — authoritative checkout
-- -----------------------------------------------------------------------------

create or replace function public.place_order(
  p_address_id uuid default null,
  p_fulfillment public.order_fulfillment default 'delivery',
  p_payment_method public.order_payment_method default 'cash',
  p_promo_code text default null,
  p_pet_id uuid default null,
  p_customer_note text default null,
  p_scheduled_for timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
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

comment on function public.place_order is
  'SECURITY DEFINER checkout: option-aware prices, deterministic stock locks, promo.';

grant execute on function public.place_order(
  uuid,
  public.order_fulfillment,
  public.order_payment_method,
  text,
  uuid,
  text,
  timestamptz
) to authenticated;

-- -----------------------------------------------------------------------------
-- attach_prescription — link Rx to a pending order
-- -----------------------------------------------------------------------------

create or replace function public.attach_prescription(
  p_order_id uuid,
  p_prescription_id uuid
)
returns public.orders
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_rx public.prescriptions%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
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

  select * into v_rx
  from public.prescriptions rx
  where rx.id = p_prescription_id
    and rx.deleted_at is null
  for update;

  if not found then
    raise exception 'prescription not found' using errcode = 'P0001';
  end if;

  if v_rx.customer_id <> v_uid and not public.is_staff() then
    raise exception 'not your prescription' using errcode = '42501';
  end if;

  if v_rx.store_id <> v_order.store_id then
    raise exception 'prescription store mismatch' using errcode = 'P0001';
  end if;

  if v_rx.order_id is not null and v_rx.order_id <> v_order.id then
    raise exception 'prescription already linked to another order'
      using errcode = 'P0001';
  end if;

  -- Re-link of an already-approved Rx needs pharmacist re-review for this order
  update public.prescriptions
  set order_id = v_order.id,
      status = case
        when v_rx.status = 'approved'
             and (v_rx.order_id is null or v_rx.order_id is distinct from v_order.id)
          then 'pending'::public.prescription_status
        else v_rx.status
      end,
      reviewed_at = case
        when v_rx.status = 'approved'
             and (v_rx.order_id is null or v_rx.order_id is distinct from v_order.id)
          then null
        else v_rx.reviewed_at
      end,
      reviewed_by_pharmacist_id = case
        when v_rx.status = 'approved'
             and (v_rx.order_id is null or v_rx.order_id is distinct from v_order.id)
          then null
        else v_rx.reviewed_by_pharmacist_id
      end,
      updated_at = timezone('utc', now())
  where id = v_rx.id;

  update public.orders
  set prescription_id = v_rx.id,
      updated_at = timezone('utc', now())
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

comment on function public.attach_prescription is
  'SECURITY DEFINER: attach customer prescription to new/scheduled order (same store).';

grant execute on function public.attach_prescription(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- transition_order_status — guarded status machine
-- -----------------------------------------------------------------------------

create or replace function public.transition_order_status(
  p_order_id uuid,
  p_to_status public.order_status,
  p_note text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public, extensions
as $$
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

comment on function public.transition_order_status is
  'SECURITY DEFINER order status machine for store members, customers, staff.';

grant execute on function public.transition_order_status(
  uuid,
  public.order_status,
  text
) to authenticated;
