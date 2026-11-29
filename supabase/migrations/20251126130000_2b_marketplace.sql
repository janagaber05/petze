-- =============================================================================
-- Phase 2b — Marketplace + kennels + litters + favorites
-- RLS: 2f. Seed: 2g.
--
-- 2e NOTE: Existing customers become vendor/service_provider via the
-- verifications workflow (not by self-updating profiles.requested_role).
-- requested_role remains signup-intent only (see 2a).
--
-- 2f NOTES:
--   - Deny non-staff UPDATE of views_count (increment_listing_view only).
--   - Public map/list reads go through listings_public_v (public_location only).
--   - Never grant SELECT on listings.location or listings.location_salt to anon/non-owners.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

-- Mock UI uses 'sale' | 'adopt' | 'swap'; normalize 'adopt' → adoption in services/seed.
create type public.listing_type as enum ('sale', 'adoption', 'swap');

create type public.listing_status as enum (
  'draft',
  'pending',      -- awaiting moderation / kennel publish
  'available',    -- live in marketplace (mock: available / live) — staff only
  'sold',
  'closed',       -- withdrawn by seller
  'hidden'        -- hidden by moderation — staff only
);

create type public.listing_seller_kind as enum ('individual', 'kennel');

create type public.kennel_parent_role as enum ('dam', 'sire');

-- Matches Saved screen kinds in src/data/profile.js (stores/services/places FKs in later parts)
create type public.favorite_target_type as enum (
  'listing',
  'store',
  'service_provider',
  'place'
);

-- -----------------------------------------------------------------------------
-- Staff helpers (admin | moderator)
-- -----------------------------------------------------------------------------

create or replace function public.is_staff()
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
      and p.role in ('admin'::public.app_role, 'moderator'::public.app_role)
      and p.deleted_at is null
  );
$$;

comment on function public.is_staff() is
  'SECURITY DEFINER: current user is admin or moderator.';

create or replace function public.is_service_role()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role';
$$;

-- Jitter a private point using a private salt (never expose salt publicly).
-- Angle from salt; distance uniformly derived in [300, 700] m — not reversible from listing id.
create or replace function public.compute_public_location(
  p_location geography(point, 4326),
  p_salt double precision
)
returns geography(point, 4326)
language plpgsql
immutable
as $$
declare
  lat double precision;
  lng double precision;
  salt double precision;
  ang double precision;
  dist_m double precision;
  dist_deg double precision;
  t double precision;
begin
  if p_location is null then
    return null;
  end if;

  -- Normalize salt into [0, 1)
  salt := coalesce(p_salt, 0);
  salt := salt - floor(salt);
  if salt < 0 then
    salt := salt + 1;
  end if;

  lng := st_x(p_location::geometry);
  lat := st_y(p_location::geometry);

  ang := 2 * pi() * salt;
  -- Second independent-ish fraction for distance band
  t := abs(sin(salt * 12.9898) * 43758.5453);
  t := t - floor(t);
  dist_m := 300.0 + 400.0 * t; -- 300–700 m
  dist_deg := dist_m / 111320.0;

  return st_setsrid(
    st_makepoint(
      lng + (dist_deg * cos(ang)) / greatest(cos(radians(lat)), 0.01),
      lat + (dist_deg * sin(ang))
    ),
    4326
  )::geography;
end;
$$;

comment on function public.compute_public_location(geography, double precision) is
  'Jitters a private point using private location_salt (angle + 300–700m).';

-- -----------------------------------------------------------------------------
-- Kennels
-- -----------------------------------------------------------------------------

create table public.kennels (
  id uuid primary key default gen_random_uuid(),
  -- Vendor profile that owns/manages this kennel
  owner_id uuid not null references public.profiles (id),
  -- TODO(2c): FK → public.stores(id) when Order Now / vendor stores exist
  store_id uuid,
  slug text unique,
  name_en text not null,
  name_ar text,
  cover_url text,
  logo_url text,
  is_verified boolean not null default false,
  city_id uuid references public.cities (id),
  address_line text,
  location geography(point, 4326),
  phone text,
  whatsapp text,
  years_active int check (years_active is null or years_active >= 0),
  about_en text,
  about_ar text,
  -- [{ "day_en": "Sat–Thu", "day_ar": "...", "hours_en": "10 AM – 6 PM", "hours_ar": "..." }]
  visiting_hours jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index kennels_owner_id_idx on public.kennels (owner_id);
create index kennels_store_id_idx on public.kennels (store_id) where store_id is not null;
create index kennels_city_id_idx on public.kennels (city_id);
create index kennels_location_gix on public.kennels using gist (location);
create index kennels_slug_idx on public.kennels (slug);

create trigger kennels_set_updated_at
  before update on public.kennels
  for each row execute function public.set_updated_at();

-- Only staff/service_role may set kennels.is_verified
create or replace function public.protect_kennel_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'kennels.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.is_verified is distinct from old.is_verified and not public.is_staff() then
      raise exception 'kennels.is_verified can only be changed by staff'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger kennels_protect_trust_columns
  before insert or update on public.kennels
  for each row execute function public.protect_kennel_trust_columns();

-- Breeds a kennel specializes in (M:N)
create table public.kennel_breeds (
  kennel_id uuid not null references public.kennels (id) on delete cascade,
  breed_id uuid not null references public.breeds (id),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (kennel_id, breed_id)
);

create index kennel_breeds_breed_id_idx on public.kennel_breeds (breed_id);

-- Breeding stock (dam / sire)
create table public.kennel_parents (
  id uuid primary key default gen_random_uuid(),
  kennel_id uuid not null references public.kennels (id) on delete cascade,
  name text not null,
  role public.kennel_parent_role not null,
  breed_id uuid references public.breeds (id),
  breed_other text,
  photo_url text,
  health_tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index kennel_parents_kennel_id_idx on public.kennel_parents (kennel_id);
create index kennel_parents_breed_id_idx on public.kennel_parents (breed_id);

create trigger kennel_parents_set_updated_at
  before update on public.kennel_parents
  for each row execute function public.set_updated_at();

-- Litters
create table public.litters (
  id uuid primary key default gen_random_uuid(),
  kennel_id uuid not null references public.kennels (id) on delete cascade,
  name_en text not null,
  name_ar text,
  dam_id uuid references public.kennel_parents (id),
  sire_id uuid references public.kennel_parents (id),
  breed_id uuid references public.breeds (id),
  birth_date date,
  total_count int not null default 0 check (total_count >= 0),
  available_count int not null default 0 check (available_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  check (available_count <= total_count)
);

create index litters_kennel_id_idx on public.litters (kennel_id);
create index litters_dam_id_idx on public.litters (dam_id);
create index litters_sire_id_idx on public.litters (sire_id);
create index litters_breed_id_idx on public.litters (breed_id);

create trigger litters_set_updated_at
  before update on public.litters
  for each row execute function public.set_updated_at();

-- Dam/sire must belong to the same kennel as the litter
create or replace function public.enforce_litter_parents_same_kennel()
returns trigger
language plpgsql
as $$
declare
  v_kennel uuid;
begin
  if new.dam_id is not null then
    select kp.kennel_id into v_kennel
    from public.kennel_parents kp
    where kp.id = new.dam_id
      and kp.deleted_at is null;

    if v_kennel is null then
      raise exception 'litters.dam_id % not found', new.dam_id
        using errcode = '23503';
    end if;
    if v_kennel is distinct from new.kennel_id then
      raise exception 'litters.dam_id must belong to the same kennel_id'
        using errcode = '23514';
    end if;
  end if;

  if new.sire_id is not null then
    select kp.kennel_id into v_kennel
    from public.kennel_parents kp
    where kp.id = new.sire_id
      and kp.deleted_at is null;

    if v_kennel is null then
      raise exception 'litters.sire_id % not found', new.sire_id
        using errcode = '23503';
    end if;
    if v_kennel is distinct from new.kennel_id then
      raise exception 'litters.sire_id must belong to the same kennel_id'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger litters_enforce_parents_same_kennel
  before insert or update of kennel_id, dam_id, sire_id on public.litters
  for each row execute function public.enforce_litter_parents_same_kennel();

-- -----------------------------------------------------------------------------
-- Marketplace listings
-- -----------------------------------------------------------------------------

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  -- Seed parity with mock listing ids (golden, kennel-gold-1, …)
  slug text unique,
  seller_profile_id uuid not null references public.profiles (id),
  seller_kind public.listing_seller_kind not null default 'individual',
  kennel_id uuid references public.kennels (id),
  litter_id uuid references public.litters (id),
  dam_id uuid references public.kennel_parents (id),
  sire_id uuid references public.kennel_parents (id),
  -- Optional link to Pet Profile Hub
  pet_id uuid references public.pets (id),
  listing_type public.listing_type not null default 'sale',
  status public.listing_status not null default 'draft',
  title_en text not null,
  title_ar text,
  description_en text,
  description_ar text,
  species public.pet_species not null default 'dog',
  breed_id uuid references public.breeds (id),
  breed_other text,
  gender public.pet_gender not null default 'unknown',
  age_months int check (age_months is null or age_months >= 0),
  -- Integer minor units (piastres). 1 EGP = 100. Free/adoption/swap often 0.
  price_amount int not null default 0 check (price_amount >= 0),
  currency char(3) not null default 'EGP',
  city_id uuid references public.cities (id),
  -- PRIVATE exact point — never expose to public clients
  location geography(point, 4326),
  -- PRIVATE salt for public_location jitter (never in listings_public_v; 2f: owner/staff only)
  location_salt double precision not null default random(),
  -- PUBLIC jittered 300–700m point for maps (recomputed only when location changes)
  public_location geography(point, 4326),
  is_vaccinated boolean not null default false,
  has_microchip boolean not null default false,
  microchip_number text,
  vet_checked boolean not null default false,
  health_guarantee boolean not null default false,
  health_guarantee_days int not null default 0 check (health_guarantee_days >= 0),
  traits text[] not null default '{}',
  adoption_requirements text[] not null default '{}',
  looking_for text[] not null default '{}',
  -- Only via public.increment_listing_view(); 2f must deny direct column updates
  views_count int not null default 0 check (views_count >= 0),
  moderated_by uuid references public.profiles (id),
  moderated_at timestamptz,
  rejection_reason text,
  published_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  check (
    seller_kind <> 'kennel'
    or kennel_id is not null
  ),
  -- Welfare: no dog/cat sales under 2 months when age is known
  check (
    not (
      listing_type = 'sale'
      and species in ('dog'::public.pet_species, 'cat'::public.pet_species)
      and age_months is not null
      and age_months < 2
    )
  )
);

create index listings_seller_profile_id_idx on public.listings (seller_profile_id);
create index listings_kennel_id_idx on public.listings (kennel_id);
create index listings_litter_id_idx on public.listings (litter_id);
create index listings_pet_id_idx on public.listings (pet_id) where pet_id is not null;
create index listings_type_status_idx on public.listings (listing_type, status);
create index listings_city_id_idx on public.listings (city_id);
create index listings_breed_id_idx on public.listings (breed_id);
create index listings_location_gix on public.listings using gist (location);
create index listings_public_location_gix on public.listings using gist (public_location);
create index listings_published_at_idx on public.listings (published_at desc nulls last);
create index listings_status_available_idx
  on public.listings (created_at desc)
  where status = 'available' and deleted_at is null;
create index listings_moderated_by_idx on public.listings (moderated_by)
  where moderated_by is not null;

-- Trigram search on bilingual titles
create index listings_title_en_trgm_idx on public.listings using gin (title_en gin_trgm_ops);
create index listings_title_ar_trgm_idx on public.listings using gin (title_ar gin_trgm_ops);

create trigger listings_set_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

-- Maintain public_location from private location + private salt.
-- Recompute ONLY when location changes (salt stays stable; never derived from public id).
create or replace function public.set_listing_public_location()
returns trigger
language plpgsql
as $$
begin
  -- Always mint a private salt on insert; ignore client-supplied values for non-staff
  if tg_op = 'INSERT' then
    if not public.is_service_role() and not public.is_staff() then
      new.location_salt := random();
    elsif new.location_salt is null then
      new.location_salt := random();
    end if;
  elsif new.location_salt is distinct from old.location_salt
        and not public.is_service_role()
        and not public.is_staff() then
    raise exception 'listings.location_salt is private and cannot be changed'
      using errcode = '42501';
  end if;

  if new.location is null then
    new.public_location := null;
  elsif tg_op = 'INSERT' or new.location is distinct from old.location then
    new.public_location := public.compute_public_location(new.location, new.location_salt);
  end if;

  return new;
end;
$$;

create trigger listings_set_public_location
  before insert or update of location, location_salt on public.listings
  for each row execute function public.set_listing_public_location();

-- Trust + views_count + moderation guards
create or replace function public.protect_listing_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.vet_checked is true and not public.is_staff() then
      raise exception 'listings.vet_checked can only be set by staff'
        using errcode = '42501';
    end if;

    if new.status in ('available'::public.listing_status, 'hidden'::public.listing_status)
       and not public.is_staff() then
      raise exception 'listings.status % requires staff (moderation)', new.status
        using errcode = '42501';
    end if;

    if new.views_count <> 0 and not public.is_staff() then
      raise exception 'listings.views_count cannot be set on insert'
        using errcode = '42501';
    end if;

    if (new.moderated_by is not null or new.moderated_at is not null or new.rejection_reason is not null)
       and not public.is_staff() then
      raise exception 'listings moderation fields require staff'
        using errcode = '42501';
    end if;

  elsif tg_op = 'UPDATE' then
    -- Hidden listings are frozen for non-staff (any status change rejected)
    if old.status = 'hidden'::public.listing_status
       and new.status is distinct from old.status
       and not public.is_staff() then
      raise exception 'hidden listings can only be un-hidden or moved by staff'
        using errcode = '42501';
    end if;

    if new.vet_checked is distinct from old.vet_checked and not public.is_staff() then
      raise exception 'listings.vet_checked can only be changed by staff'
        using errcode = '42501';
    end if;

    -- Material edits to a live listing require re-review (before available/hidden checks)
    if old.status = 'available'::public.listing_status
       and not public.is_staff()
       and (
         new.title_en is distinct from old.title_en
         or new.title_ar is distinct from old.title_ar
         or new.description_en is distinct from old.description_en
         or new.description_ar is distinct from old.description_ar
         or new.price_amount is distinct from old.price_amount
         or new.currency is distinct from old.currency
         or new.listing_type is distinct from old.listing_type
         or new.species is distinct from old.species
         or new.breed_id is distinct from old.breed_id
         or new.age_months is distinct from old.age_months
         or new.gender is distinct from old.gender
       ) then
      new.status := 'pending'::public.listing_status;
      new.published_at := null;
    end if;

    if new.status is distinct from old.status
       and new.status in ('available'::public.listing_status, 'hidden'::public.listing_status)
       and not public.is_staff() then
      raise exception 'listings.status % requires staff (moderation)', new.status
        using errcode = '42501';
    end if;

    if new.views_count is distinct from old.views_count then
      if coalesce(current_setting('petze.allow_view_increment', true), '') <> '1'
         and not public.is_staff() then
        raise exception 'listings.views_count may only change via increment_listing_view()'
          using errcode = '42501';
      end if;
    end if;

    if (
         new.moderated_by is distinct from old.moderated_by
         or new.moderated_at is distinct from old.moderated_at
         or new.rejection_reason is distinct from old.rejection_reason
       )
       and not public.is_staff() then
      raise exception 'listings moderation fields require staff'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger listings_protect_trust_columns
  before insert or update on public.listings
  for each row execute function public.protect_listing_trust_columns();

-- Image changes on a live listing also send it back to pending
create or replace function public.listing_images_require_rereview()
returns trigger
language plpgsql
as $$
declare
  v_listing_id uuid;
begin
  if public.is_service_role() or public.is_staff() then
    return coalesce(new, old);
  end if;

  v_listing_id := coalesce(new.listing_id, old.listing_id);

  update public.listings
  set
    status = 'pending'::public.listing_status,
    published_at = null,
    updated_at = timezone('utc', now())
  where id = v_listing_id
    and status = 'available'::public.listing_status
    and deleted_at is null;

  return coalesce(new, old);
end;
$$;

-- Atomic view counter (bypass for views_count only via GUC flag)
create or replace function public.increment_listing_view(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform set_config('petze.allow_view_increment', '1', true);

  update public.listings
  set views_count = views_count + 1
  where id = p_listing_id
    and deleted_at is null
    and status = 'available'::public.listing_status;

  if not found then
    -- No-op for missing/non-public listings (avoid leaking existence)
    return;
  end if;
end;
$$;

comment on function public.increment_listing_view(uuid) is
  'SECURITY DEFINER: increments listings.views_count for available listings only.';

revoke all on function public.increment_listing_view(uuid) from public;
grant execute on function public.increment_listing_view(uuid) to authenticated, anon;

-- Public marketplace projection (no private location / microchip / moderation internals)
-- 2f: grant SELECT on this view to anon/authenticated; revoke direct SELECT of location on listings.
create or replace view public.listings_public_v
with (security_invoker = true)
as
select
  l.id,
  l.slug,
  l.seller_profile_id,
  l.seller_kind,
  l.kennel_id,
  l.litter_id,
  l.dam_id,
  l.sire_id,
  l.pet_id,
  l.listing_type,
  l.status,
  l.title_en,
  l.title_ar,
  l.description_en,
  l.description_ar,
  l.species,
  l.breed_id,
  l.breed_other,
  l.gender,
  l.age_months,
  l.price_amount,
  l.currency,
  l.city_id,
  l.public_location,
  l.is_vaccinated,
  l.has_microchip,
  l.vet_checked,
  l.health_guarantee,
  l.health_guarantee_days,
  l.traits,
  l.adoption_requirements,
  l.looking_for,
  l.views_count,
  l.published_at,
  l.created_at,
  l.updated_at
from public.listings l
where l.deleted_at is null
  and l.status = 'available'::public.listing_status;

comment on view public.listings_public_v is
  'Public marketplace rows; maps must use public_location (private location omitted).';

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  url text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index listing_images_listing_id_idx
  on public.listing_images (listing_id, sort_order);

create trigger listing_images_set_updated_at
  before update on public.listing_images
  for each row execute function public.set_updated_at();

create trigger listing_images_require_rereview
  after insert or update or delete on public.listing_images
  for each row execute function public.listing_images_require_rereview();

create table public.listing_documents (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  title_en text not null,
  title_ar text,
  doc_type public.pet_document_type not null default 'pdf',
  file_url text not null,
  preview_url text,
  issued_on date,
  is_verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index listing_documents_listing_id_idx on public.listing_documents (listing_id);

create trigger listing_documents_set_updated_at
  before update on public.listing_documents
  for each row execute function public.set_updated_at();

-- Only staff/service_role may set listing_documents.is_verified
create or replace function public.protect_listing_document_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'listing_documents.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.is_verified is distinct from old.is_verified and not public.is_staff() then
      raise exception 'listing_documents.is_verified can only be changed by staff'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger listing_documents_protect_trust_columns
  before insert or update on public.listing_documents
  for each row execute function public.protect_listing_document_trust_columns();

-- -----------------------------------------------------------------------------
-- Favorites / Saved
-- Polymorphic target_id: listing → listings.id; store/service_provider/place
-- validated in app until those tables exist (2c / 2d).
-- -----------------------------------------------------------------------------

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.favorite_target_type not null,
  target_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (profile_id, target_type, target_id)
);

create index favorites_profile_id_idx on public.favorites (profile_id);
create index favorites_target_idx on public.favorites (target_type, target_id);
