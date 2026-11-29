-- =============================================================================
-- Phase 2d — Services, SOS, places, lost & found
-- service_providers (+ members/services/hours), adoptions, sos_partners,
-- stray_reports, places, lost_found (+ sightings)
-- Also: pet_medical_history.verified_by_provider_id FK
--
-- PRIVACY MODEL (listings, stray_reports, lost_found_posts, lost_found_sightings):
--   Exact location + location_salt must NEVER be readable via table SELECT.
--   security_invoker views alone are NOT enough if the base table is selectable.
-- TODO(2f): Column-level privileges —
--   REVOKE ALL ON these tables FROM anon, authenticated;
--   GRANT SELECT (every column EXCEPT location, location_salt) TO authenticated
--     (and anon where public reads are intended);
--   Exact coords only via security definer RPCs:
--     get_listing_location, get_stray_report_location, get_lost_found_location,
--     get_lost_found_sighting_location (defined below).
-- TODO(2f): Function execute lockdown —
--   REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
--   then explicitly GRANT EXECUTE only on intended RPCs
--     (authenticated for most; anon only for nearest_* and public read helpers);
--   ALTER DEFAULT PRIVILEGES IN SCHEMA public
--     REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
--   so new functions are not executable by everyone by default.
-- RLS row policies + grants: 2f. Seed: 2g.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Shared geo-privacy trigger (listings already have their own in 2b)
-- -----------------------------------------------------------------------------

create or replace function public.set_geo_privacy_public_location()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_service_role() and not public.is_staff() then
      new.location_salt := random();
    elsif new.location_salt is null then
      new.location_salt := random();
    end if;
  elsif new.location_salt is distinct from old.location_salt
        and not public.is_service_role()
        and not public.is_staff() then
    raise exception '%.location_salt is private and cannot be changed', tg_table_name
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

comment on function public.set_geo_privacy_public_location() is
  'Maintains public_location from private location + location_salt (300–700m jitter).';

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.provider_type as enum (
  'vet',
  'groomer',
  'boarding',
  'shelter',
  'trainer'
);

create type public.provider_open_status as enum (
  'open',
  'closed',
  'emergency' -- vet SOS / emergency available
);

create type public.provider_member_role as enum (
  'owner',
  'manager',
  'staff'
);

create type public.sos_partner_member_role as enum (
  'owner',
  'manager',
  'staff'
);

create type public.weekday as enum (
  'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'
);

create type public.adoption_pet_status as enum (
  'available',
  'pending',
  'adopted',
  'removed'
);

create type public.adoption_application_status as enum (
  'new',
  'reviewing',
  'approved',
  'rejected',
  'withdrawn'
);

create type public.stray_animal_type as enum ('dog', 'cat', 'other');

create type public.stray_consciousness as enum (
  'alert',
  'weak',
  'unresponsive'
);

create type public.stray_report_status as enum (
  'new',
  'assigned',
  'picked_up',
  'closed'
);

create type public.place_category as enum (
  'cafes',
  'restaurants',
  'parks',
  'malls',
  'hotels',
  'day_trips'
);

create type public.place_setting as enum ('indoor', 'outdoor', 'both');

create type public.lost_found_mode as enum (
  'lost',
  'found',
  'reunited'
);

create type public.lost_found_status as enum (
  'active',
  'reunited',
  'closed',
  'hidden'
);

-- -----------------------------------------------------------------------------
-- Service providers
-- -----------------------------------------------------------------------------

create table public.service_providers (
  id uuid primary key default gen_random_uuid(),
  slug text unique, -- seed parity: vet-paws, shelter-hope, …
  owner_id uuid not null references public.profiles (id),
  provider_type public.provider_type not null,
  name_en text not null,
  name_ar text,
  type_label_en text,
  type_label_ar text,
  specialty_en text,
  specialty_ar text,
  description_en text,
  description_ar text,
  cover_url text,
  logo_url text,
  gallery_urls text[] not null default '{}',
  is_verified boolean not null default false,
  open_status public.provider_open_status not null default 'closed',
  is_open_24h boolean not null default false,
  -- Vet SOS network (admin can exclude); emergency toggle for open list
  is_sos_network boolean not null default false,
  is_emergency_available boolean not null default false,
  offers_home_visits boolean not null default false,
  city_id uuid references public.cities (id),
  area_label text,
  address_line text,
  location geography(point, 4326),
  phone text,
  whatsapp text,
  instagram text,
  website text,
  pet_types text[] not null default '{}', -- Dogs, Cats, …
  tags text[] not null default '{}',
  training_formats text[] not null default '{}',
  -- Temp closure overlay
  temp_closed boolean not null default false,
  temp_closed_until timestamptz,
  temp_closed_reason text,
  rating_avg numeric(3, 2) not null default 0
    check (rating_avg >= 0 and rating_avg <= 5),
  rating_count int not null default 0 check (rating_count >= 0),
  is_active boolean not null default true,
  is_suspended boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index service_providers_owner_id_idx on public.service_providers (owner_id);
create index service_providers_type_idx on public.service_providers (provider_type);
create index service_providers_city_id_idx on public.service_providers (city_id);
create index service_providers_location_gix on public.service_providers using gist (location);
create index service_providers_slug_idx on public.service_providers (slug);
create index service_providers_sos_idx
  on public.service_providers (provider_type)
  where is_sos_network = true
    and is_emergency_available = true
    and is_active = true
    and is_suspended = false
    and deleted_at is null;

create trigger service_providers_set_updated_at
  before update on public.service_providers
  for each row execute function public.set_updated_at();

-- Staff/service_role only: is_verified, is_suspended, is_sos_network, is_active,
-- rating_avg, rating_count (ratings maintained by reviews trigger in 2e).
create or replace function public.protect_provider_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() or public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true then
      raise exception 'service_providers.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
    if new.is_suspended is true then
      raise exception 'service_providers.is_suspended can only be set by staff'
        using errcode = '42501';
    end if;
    if new.is_sos_network is true then
      raise exception 'service_providers.is_sos_network can only be set by staff'
        using errcode = '42501';
    end if;
    -- Non-staff inserts start active; cannot self-deactivate on create either
    if new.is_active is not true then
      raise exception 'service_providers.is_active can only be changed by staff'
        using errcode = '42501';
    end if;
    if coalesce(new.rating_avg, 0) <> 0 or coalesce(new.rating_count, 0) <> 0 then
      raise exception 'service_providers ratings are system-managed'
        using errcode = '42501';
    end if;
    new.rating_avg := 0;
    new.rating_count := 0;
  else
    if new.is_verified is distinct from old.is_verified then
      raise exception 'service_providers.is_verified can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.is_suspended is distinct from old.is_suspended then
      raise exception 'service_providers.is_suspended can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.is_sos_network is distinct from old.is_sos_network then
      raise exception 'service_providers.is_sos_network can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'service_providers.is_active can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.rating_avg is distinct from old.rating_avg
       or new.rating_count is distinct from old.rating_count then
      raise exception 'service_providers ratings are system-managed (2e reviews trigger)'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger service_providers_protect_trust_columns
  before insert or update on public.service_providers
  for each row execute function public.protect_provider_trust_columns();

-- 2a TODO: medical history verification → provider
alter table public.pet_medical_history
  add constraint pet_medical_history_verified_by_provider_id_fkey
  foreign key (verified_by_provider_id) references public.service_providers (id);

-- -----------------------------------------------------------------------------
-- Provider members (mirrors store_members)
-- -----------------------------------------------------------------------------

create table public.provider_members (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  member_role public.provider_member_role not null default 'staff',
  display_name text,
  title_en text,
  title_ar text,
  photo_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (provider_id, profile_id)
);

create index provider_members_profile_id_idx on public.provider_members (profile_id);
create index provider_members_provider_role_idx
  on public.provider_members (provider_id, member_role)
  where deleted_at is null;

create trigger provider_members_set_updated_at
  before update on public.provider_members
  for each row execute function public.set_updated_at();

create or replace function public.providers_insert_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.provider_members (provider_id, profile_id, member_role)
  values (new.id, new.owner_id, 'owner')
  on conflict (provider_id, profile_id) do update
    set member_role = 'owner',
        deleted_at = null,
        updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger providers_insert_owner_member
  after insert on public.service_providers
  for each row execute function public.providers_insert_owner_member();

create or replace function public.providers_sync_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    insert into public.provider_members (provider_id, profile_id, member_role)
    values (new.id, new.owner_id, 'owner')
    on conflict (provider_id, profile_id) do update
      set member_role = 'owner',
          deleted_at = null,
          updated_at = timezone('utc', now());
  end if;
  return new;
end;
$$;

create trigger providers_sync_owner_member
  after update of owner_id on public.service_providers
  for each row execute function public.providers_sync_owner_member();

create or replace function public.is_provider_member(
  p_provider_id uuid,
  p_roles public.provider_member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.provider_members pm
    where pm.provider_id = p_provider_id
      and pm.profile_id = auth.uid()
      and pm.deleted_at is null
      and (
        p_roles is null
        or pm.member_role = any (p_roles)
      )
  );
$$;

comment on function public.is_provider_member(uuid, public.provider_member_role[]) is
  'True if auth.uid() is an active member of the provider; optional role filter.';

-- -----------------------------------------------------------------------------
-- Services catalog (grouped guide)
-- -----------------------------------------------------------------------------

create table public.provider_service_groups (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  slug text,
  name_en text not null,
  name_ar text,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (provider_id, slug)
);

create index provider_service_groups_provider_id_idx
  on public.provider_service_groups (provider_id, sort_order);

create trigger provider_service_groups_set_updated_at
  before update on public.provider_service_groups
  for each row execute function public.set_updated_at();

create table public.provider_services (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  group_id uuid references public.provider_service_groups (id) on delete set null,
  slug text,
  name_en text not null,
  name_ar text,
  description_en text,
  description_ar text,
  -- "from" price in minor units (contact-only; not checkout)
  price_from_amount int check (price_from_amount is null or price_from_amount >= 0),
  currency char(3) not null default 'EGP',
  duration_label text,
  capacity_label text,
  formats text[] not null default '{}',
  photo_url text,
  before_photo_url text,
  after_photo_url text,
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (provider_id, slug)
);

create index provider_services_provider_id_idx on public.provider_services (provider_id);
create index provider_services_group_id_idx on public.provider_services (group_id);

create trigger provider_services_set_updated_at
  before update on public.provider_services
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Working hours
-- -----------------------------------------------------------------------------

create table public.provider_working_hours (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  day public.weekday not null,
  is_open boolean not null default true,
  open_time time,
  close_time time,
  break_start time,
  break_end time,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (provider_id, day),
  check (
    not is_open
    or (open_time is not null and close_time is not null)
  )
);

create index provider_working_hours_provider_id_idx
  on public.provider_working_hours (provider_id);

create trigger provider_working_hours_set_updated_at
  before update on public.provider_working_hours
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Shelter adoptions
-- -----------------------------------------------------------------------------

create table public.adoption_pets (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  -- Optional sync to marketplace listings (listing_type = adoption)
  listing_id uuid references public.listings (id),
  name text not null,
  species public.pet_species not null default 'dog',
  breed_id uuid references public.breeds (id),
  breed_other text,
  gender public.pet_gender not null default 'unknown',
  age_label text,
  age_months int check (age_months is null or age_months >= 0),
  photo_url text,
  photo_urls text[] not null default '{}',
  description_en text,
  description_ar text,
  requirements text[] not null default '{}',
  is_vaccinated boolean not null default false,
  status public.adoption_pet_status not null default 'available',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index adoption_pets_provider_id_idx on public.adoption_pets (provider_id);
create index adoption_pets_status_idx on public.adoption_pets (provider_id, status);
create index adoption_pets_listing_id_idx on public.adoption_pets (listing_id);

create trigger adoption_pets_set_updated_at
  before update on public.adoption_pets
  for each row execute function public.set_updated_at();

create table public.adoption_applications (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.service_providers (id) on delete cascade,
  adoption_pet_id uuid not null references public.adoption_pets (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id),
  status public.adoption_application_status not null default 'new',
  message text,
  home_type text,
  has_yard boolean,
  has_other_pets boolean,
  phone text,
  reject_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index adoption_applications_provider_id_idx
  on public.adoption_applications (provider_id, status);
create index adoption_applications_pet_id_idx
  on public.adoption_applications (adoption_pet_id);
create index adoption_applications_applicant_id_idx
  on public.adoption_applications (applicant_id);

create trigger adoption_applications_set_updated_at
  before update on public.adoption_applications
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- SOS partners (stray intake network — distinct from vet SOS toggles)
-- -----------------------------------------------------------------------------

create table public.sos_partners (
  id uuid primary key default gen_random_uuid(),
  slug text unique, -- seed parity: sp-maadi-rescue, …
  owner_id uuid not null references public.profiles (id),
  -- Optional link when partner is also a service_provider (shelter/vet)
  provider_id uuid references public.service_providers (id),
  name_en text not null,
  name_ar text,
  photo_url text,
  area_label text,
  city_id uuid references public.cities (id),
  location geography(point, 4326),
  phone text,
  whatsapp text,
  is_verified boolean not null default false,
  accepts_dogs boolean not null default true,
  accepts_cats boolean not null default true,
  free_intake boolean not null default true,
  capacity int check (capacity is null or capacity >= 0),
  -- null = follow computed open; true/false = admin override
  open_override boolean,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index sos_partners_owner_id_idx on public.sos_partners (owner_id);
create index sos_partners_provider_id_idx on public.sos_partners (provider_id);
create index sos_partners_city_id_idx on public.sos_partners (city_id);
create index sos_partners_location_gix on public.sos_partners using gist (location);
create index sos_partners_slug_idx on public.sos_partners (slug);

create trigger sos_partners_set_updated_at
  before update on public.sos_partners
  for each row execute function public.set_updated_at();

create or replace function public.protect_sos_partner_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'sos_partners.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
  elsif new.is_verified is distinct from old.is_verified and not public.is_staff() then
    raise exception 'sos_partners.is_verified can only be changed by staff'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE'
     and new.open_override is distinct from old.open_override
     and not public.is_staff() then
    raise exception 'sos_partners.open_override can only be changed by staff'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger sos_partners_protect_trust_columns
  before insert or update on public.sos_partners
  for each row execute function public.protect_sos_partner_trust_columns();

create table public.sos_partner_members (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.sos_partners (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  member_role public.sos_partner_member_role not null default 'staff',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (partner_id, profile_id)
);

create index sos_partner_members_profile_id_idx
  on public.sos_partner_members (profile_id);
create index sos_partner_members_partner_role_idx
  on public.sos_partner_members (partner_id, member_role)
  where deleted_at is null;

create trigger sos_partner_members_set_updated_at
  before update on public.sos_partner_members
  for each row execute function public.set_updated_at();

create or replace function public.sos_partners_insert_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.sos_partner_members (partner_id, profile_id, member_role)
  values (new.id, new.owner_id, 'owner')
  on conflict (partner_id, profile_id) do update
    set member_role = 'owner',
        deleted_at = null,
        updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger sos_partners_insert_owner_member
  after insert on public.sos_partners
  for each row execute function public.sos_partners_insert_owner_member();

create or replace function public.sos_partners_sync_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    insert into public.sos_partner_members (partner_id, profile_id, member_role)
    values (new.id, new.owner_id, 'owner')
    on conflict (partner_id, profile_id) do update
      set member_role = 'owner',
          deleted_at = null,
          updated_at = timezone('utc', now());
  end if;
  return new;
end;
$$;

create trigger sos_partners_sync_owner_member
  after update of owner_id on public.sos_partners
  for each row execute function public.sos_partners_sync_owner_member();

create or replace function public.is_sos_partner_member(
  p_partner_id uuid,
  p_roles public.sos_partner_member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.sos_partner_members m
    where m.partner_id = p_partner_id
      and m.profile_id = auth.uid()
      and m.deleted_at is null
      and (
        p_roles is null
        or m.member_role = any (p_roles)
      )
  );
$$;

comment on function public.is_sos_partner_member(uuid, public.sos_partner_member_role[]) is
  'True if auth.uid() is an active member of the SOS partner; optional role filter.';

-- -----------------------------------------------------------------------------
-- Stray reports (private location + public jitter)
-- -----------------------------------------------------------------------------

create table public.stray_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id),
  animal_type public.stray_animal_type not null default 'dog',
  conditions text[] not null default '{}',
  consciousness public.stray_consciousness,
  note text,
  address_line text,
  landmark text,
  photo_urls text[] not null default '{}',
  status public.stray_report_status not null default 'new',
  partner_id uuid references public.sos_partners (id),
  assigned_at timestamptz,
  picked_up_at timestamptz,
  closed_at timestamptz,
  -- PRIVATE exact point (owner/staff/assigned partner only — 2f)
  location geography(point, 4326),
  location_salt double precision not null default random(),
  -- PUBLIC jittered 300–700m point for maps
  public_location geography(point, 4326),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index stray_reports_reporter_id_idx on public.stray_reports (reporter_id);
create index stray_reports_status_idx on public.stray_reports (status);
create index stray_reports_partner_id_idx on public.stray_reports (partner_id);
create index stray_reports_public_location_gix
  on public.stray_reports using gist (public_location);
-- Private location index for staff ops only (not exposed via public views)
create index stray_reports_location_gix
  on public.stray_reports using gist (location);

create trigger stray_reports_set_updated_at
  before update on public.stray_reports
  for each row execute function public.set_updated_at();

create trigger stray_reports_set_public_location
  before insert or update of location, location_salt on public.stray_reports
  for each row execute function public.set_geo_privacy_public_location();

-- -----------------------------------------------------------------------------
-- Places (pet-friendly venues)
-- -----------------------------------------------------------------------------

create table public.places (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  category public.place_category not null,
  name_en text not null,
  name_ar text,
  category_label_en text,
  category_label_ar text,
  area_label text,
  city_id uuid references public.cities (id),
  address_line text,
  phone text,
  cover_url text,
  photo_urls text[] not null default '{}',
  about_en text,
  about_ar text,
  setting public.place_setting not null default 'both',
  dog_sizes text[] not null default '{}', -- small/medium/large
  cats_allowed boolean not null default false,
  water_bowls boolean not null default false,
  pet_menu boolean not null default false,
  off_leash boolean not null default false,
  tags text[] not null default '{}',
  amenities text[] not null default '{}',
  -- { indoor, outdoor, leash_required, cats, sizes, notes_en, notes_ar }
  policy jsonb not null default '{}'::jsonb,
  -- [{ "day": "sun", "open": "09:00", "close": "23:00", "closed": false }]
  hours jsonb not null default '[]'::jsonb,
  location geography(point, 4326),
  is_verified boolean not null default false,
  rating_avg numeric(3, 2) not null default 0
    check (rating_avg >= 0 and rating_avg <= 5),
  rating_count int not null default 0 check (rating_count >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index places_category_idx on public.places (category);
create index places_city_id_idx on public.places (city_id);
create index places_location_gix on public.places using gist (location);
create index places_slug_idx on public.places (slug);

create trigger places_set_updated_at
  before update on public.places
  for each row execute function public.set_updated_at();

create or replace function public.protect_place_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'places.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
  else
    if new.is_verified is distinct from old.is_verified and not public.is_staff() then
      raise exception 'places.is_verified can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.rating_avg is distinct from old.rating_avg and not public.is_staff() then
      raise exception 'places.rating_avg is system-managed' using errcode = '42501';
    end if;
    if new.rating_count is distinct from old.rating_count and not public.is_staff() then
      raise exception 'places.rating_count is system-managed' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger places_protect_trust_columns
  before insert or update on public.places
  for each row execute function public.protect_place_trust_columns();

-- -----------------------------------------------------------------------------
-- Lost & found (private location + public jitter)
-- -----------------------------------------------------------------------------

create table public.lost_found_posts (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles (id),
  pet_id uuid references public.pets (id),
  mode public.lost_found_mode not null default 'lost',
  status public.lost_found_status not null default 'active',
  name text not null,
  species public.pet_species not null default 'dog',
  breed_id uuid references public.breeds (id),
  breed_other text,
  color text,
  gender public.pet_gender not null default 'unknown',
  size_label text,
  age_range text,
  collar text,
  has_microchip boolean not null default false,
  photo_url text,
  photo_urls text[] not null default '{}',
  area_label text,
  description_en text,
  description_ar text,
  -- Reward in minor units (piastres); null = none
  reward_amount int check (reward_amount is null or reward_amount >= 0),
  currency char(3) not null default 'EGP',
  contact_via_petze boolean not null default true,
  phone text,
  share_count int not null default 0 check (share_count >= 0),
  -- PRIVATE exact last-seen / found point
  location geography(point, 4326),
  location_salt double precision not null default random(),
  -- PUBLIC jittered map point
  public_location geography(point, 4326),
  reunited_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index lost_found_posts_poster_id_idx on public.lost_found_posts (poster_id);
create index lost_found_posts_mode_status_idx
  on public.lost_found_posts (mode, status);
create index lost_found_posts_species_idx on public.lost_found_posts (species);
create index lost_found_posts_pet_id_idx on public.lost_found_posts (pet_id);
create index lost_found_posts_public_location_gix
  on public.lost_found_posts using gist (public_location);
create index lost_found_posts_location_gix
  on public.lost_found_posts using gist (location);
create index lost_found_posts_created_at_idx
  on public.lost_found_posts (created_at desc);

create trigger lost_found_posts_set_updated_at
  before update on public.lost_found_posts
  for each row execute function public.set_updated_at();

create trigger lost_found_posts_set_public_location
  before insert or update of location, location_salt on public.lost_found_posts
  for each row execute function public.set_geo_privacy_public_location();

-- Block direct share_count writes; use increment_lost_found_share()
create or replace function public.protect_lost_found_counters()
returns trigger
language plpgsql
as $$
declare
  v_allow text;
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.share_count := 0;
  elsif new.share_count is distinct from old.share_count then
    begin
      v_allow := current_setting('petze.allow_share_increment', true);
    exception
      when others then
        v_allow := null;
    end;

    if v_allow is distinct from 'on'
       or new.share_count <> old.share_count + 1 then
      raise exception 'lost_found_posts.share_count: use increment_lost_found_share()'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger lost_found_posts_protect_counters
  before insert or update on public.lost_found_posts
  for each row execute function public.protect_lost_found_counters();

create table public.lost_found_sightings (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.lost_found_posts (id) on delete cascade,
  reporter_id uuid references public.profiles (id),
  area_label text,
  note text,
  photo_url text,
  -- Sightings also privacy-jittered (same salt pattern)
  location geography(point, 4326),
  location_salt double precision not null default random(),
  public_location geography(point, 4326),
  seen_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index lost_found_sightings_post_id_idx
  on public.lost_found_sightings (post_id, seen_at desc);
create index lost_found_sightings_reporter_id_idx
  on public.lost_found_sightings (reporter_id);
create index lost_found_sightings_public_location_gix
  on public.lost_found_sightings using gist (public_location);

create trigger lost_found_sightings_set_updated_at
  before update on public.lost_found_sightings
  for each row execute function public.set_updated_at();

create trigger lost_found_sightings_set_public_location
  before insert or update of location, location_salt on public.lost_found_sightings
  for each row execute function public.set_geo_privacy_public_location();

-- Public-safe views (no private location / salt / sensitive ids)
-- NOTE: 2f must still revoke SELECT on base-table location + location_salt.
create or replace view public.stray_reports_public_v
with (security_invoker = true)
as
select
  r.id,
  r.animal_type,
  r.conditions,
  r.consciousness,
  r.note,
  r.photo_urls,
  r.status,
  r.partner_id,
  r.assigned_at,
  r.picked_up_at,
  r.closed_at,
  r.public_location,
  r.created_at,
  r.updated_at
from public.stray_reports r
where r.deleted_at is null;

create or replace view public.lost_found_posts_public_v
with (security_invoker = true)
as
select
  p.id,
  p.poster_id,
  p.pet_id,
  p.mode,
  p.status,
  p.name,
  p.species,
  p.breed_id,
  p.breed_other,
  p.color,
  p.gender,
  p.size_label,
  p.age_range,
  p.collar,
  p.has_microchip,
  p.photo_url,
  p.photo_urls,
  p.area_label,
  p.description_en,
  p.description_ar,
  p.reward_amount,
  p.currency,
  p.contact_via_petze,
  p.share_count,
  p.public_location,
  p.reunited_at,
  p.created_at,
  p.updated_at
from public.lost_found_posts p
where p.deleted_at is null
  and p.status <> 'hidden';

create or replace view public.lost_found_sightings_public_v
with (security_invoker = true)
as
select
  s.id,
  s.post_id,
  s.area_label,
  s.note,
  s.photo_url,
  s.public_location,
  s.seen_at,
  s.created_at
from public.lost_found_sightings s
where s.deleted_at is null;

-- =============================================================================
-- Security definer RPCs
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Exact location accessors (privacy — 2f column grants reinforce this)
-- -----------------------------------------------------------------------------

create or replace function public.get_listing_location(p_listing_id uuid)
returns geography
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_loc geography;
  v_seller uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select l.location, l.seller_profile_id
  into v_loc, v_seller
  from public.listings l
  where l.id = p_listing_id
    and l.deleted_at is null;

  if not found then
    raise exception 'listing not found' using errcode = 'P0001';
  end if;

  if not public.is_staff() and v_seller is distinct from v_uid then
    raise exception 'not allowed to read listing location' using errcode = '42501';
  end if;

  return v_loc;
end;
$$;

grant execute on function public.get_listing_location(uuid) to authenticated;

create or replace function public.get_stray_report_location(p_report_id uuid)
returns geography
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.stray_reports%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select * into v_row
  from public.stray_reports r
  where r.id = p_report_id
    and r.deleted_at is null;

  if not found then
    raise exception 'stray report not found' using errcode = 'P0001';
  end if;

  if not (
    public.is_staff()
    or v_row.reporter_id = v_uid
    or (
      v_row.partner_id is not null
      and public.is_sos_partner_member(v_row.partner_id)
    )
  ) then
    raise exception 'not allowed to read stray report location'
      using errcode = '42501';
  end if;

  return v_row.location;
end;
$$;

grant execute on function public.get_stray_report_location(uuid) to authenticated;

create or replace function public.get_lost_found_location(p_post_id uuid)
returns geography
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_poster uuid;
  v_loc geography;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select p.poster_id, p.location
  into v_poster, v_loc
  from public.lost_found_posts p
  where p.id = p_post_id
    and p.deleted_at is null;

  if not found then
    raise exception 'lost & found post not found' using errcode = 'P0001';
  end if;

  if not public.is_staff() and v_poster is distinct from v_uid then
    raise exception 'not allowed to read lost & found location'
      using errcode = '42501';
  end if;

  return v_loc;
end;
$$;

grant execute on function public.get_lost_found_location(uuid) to authenticated;

create or replace function public.get_lost_found_sighting_location(p_sighting_id uuid)
returns geography
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.lost_found_sightings%rowtype;
  v_poster uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select * into v_row
  from public.lost_found_sightings s
  where s.id = p_sighting_id
    and s.deleted_at is null;

  if not found then
    raise exception 'sighting not found' using errcode = 'P0001';
  end if;

  select p.poster_id into v_poster
  from public.lost_found_posts p
  where p.id = v_row.post_id;

  if not (
    public.is_staff()
    or v_row.reporter_id = v_uid
    or v_poster = v_uid
  ) then
    raise exception 'not allowed to read sighting location' using errcode = '42501';
  end if;

  return v_row.location;
end;
$$;

grant execute on function public.get_lost_found_sighting_location(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Nearest SOS helpers
-- -----------------------------------------------------------------------------

create or replace function public.nearest_emergency_vets(
  p_lat double precision,
  p_lng double precision,
  p_radius_m double precision default 20000,
  p_limit int default 10
)
returns table (
  id uuid,
  slug text,
  name_en text,
  name_ar text,
  phone text,
  whatsapp text,
  logo_url text,
  is_open_24h boolean,
  is_emergency_available boolean,
  location geography,
  distance_m double precision
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with origin as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g
  )
  select
    sp.id,
    sp.slug,
    sp.name_en,
    sp.name_ar,
    sp.phone,
    sp.whatsapp,
    sp.logo_url,
    sp.is_open_24h,
    sp.is_emergency_available,
    sp.location,
    st_distance(sp.location, origin.g) as distance_m
  from public.service_providers sp
  cross join origin
  where sp.deleted_at is null
    and sp.provider_type = 'vet'
    and sp.is_verified = true
    and sp.is_active = true
    and sp.is_suspended = false
    and sp.is_sos_network = true
    and (sp.is_emergency_available = true or sp.is_open_24h = true)
    and sp.temp_closed = false
    and sp.open_status <> 'closed'
    and sp.location is not null
    and st_dwithin(sp.location, origin.g, p_radius_m)
  order by distance_m
  limit greatest(1, least(coalesce(p_limit, 10), 50));
$$;

grant execute on function public.nearest_emergency_vets(
  double precision, double precision, double precision, int
) to authenticated, anon;

create or replace function public.nearest_sos_partners(
  p_lat double precision,
  p_lng double precision,
  p_animal_type public.stray_animal_type,
  p_radius_m double precision default 20000,
  p_limit int default 10
)
returns table (
  id uuid,
  slug text,
  name_en text,
  name_ar text,
  phone text,
  whatsapp text,
  photo_url text,
  free_intake boolean,
  accepts_dogs boolean,
  accepts_cats boolean,
  location geography,
  distance_m double precision
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with origin as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g
  )
  select
    sp.id,
    sp.slug,
    sp.name_en,
    sp.name_ar,
    sp.phone,
    sp.whatsapp,
    sp.photo_url,
    sp.free_intake,
    sp.accepts_dogs,
    sp.accepts_cats,
    sp.location,
    st_distance(sp.location, origin.g) as distance_m
  from public.sos_partners sp
  cross join origin
  where sp.deleted_at is null
    and sp.is_verified = true
    and sp.is_active = true
    and coalesce(sp.open_override, true) = true
    and sp.location is not null
    and (
      (p_animal_type = 'dog' and sp.accepts_dogs)
      or (p_animal_type = 'cat' and sp.accepts_cats)
      or p_animal_type = 'other'
    )
    and st_dwithin(sp.location, origin.g, p_radius_m)
  order by distance_m
  limit greatest(1, least(coalesce(p_limit, 10), 50));
$$;

grant execute on function public.nearest_sos_partners(
  double precision,
  double precision,
  public.stray_animal_type,
  double precision,
  int
) to authenticated, anon;

-- -----------------------------------------------------------------------------
-- Stray report status machine
-- -----------------------------------------------------------------------------

create or replace function public.transition_stray_report(
  p_report_id uuid,
  p_to_status public.stray_report_status,
  p_partner_id uuid default null
)
returns public.stray_reports
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.stray_reports%rowtype;
  v_from public.stray_report_status;
  v_allowed boolean := false;
  v_partner uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select * into v_row
  from public.stray_reports r
  where r.id = p_report_id
    and r.deleted_at is null
  for update;

  if not found then
    raise exception 'stray report not found' using errcode = 'P0001';
  end if;

  v_from := v_row.status;
  if v_from = p_to_status then
    return v_row;
  end if;

  if v_from = 'closed' then
    raise exception 'no transitions out of closed' using errcode = 'P0001';
  end if;

  if public.is_staff() then
    v_allowed :=
      (v_from = 'new' and p_to_status in ('assigned', 'closed'))
      or (v_from = 'assigned' and p_to_status in ('picked_up', 'closed'))
      or (v_from = 'picked_up' and p_to_status = 'closed');
  elsif v_from = 'new' and p_to_status = 'closed' and v_row.reporter_id = v_uid then
    v_allowed := true;
  elsif v_from = 'new' and p_to_status = 'assigned' then
    v_partner := coalesce(p_partner_id, v_row.partner_id);
    if v_partner is null then
      raise exception 'partner_id required to claim report' using errcode = 'P0001';
    end if;
    if public.is_sos_partner_member(v_partner) then
      v_allowed := true;
    end if;
  elsif v_from = 'assigned' and p_to_status = 'picked_up' then
    if v_row.partner_id is not null
       and public.is_sos_partner_member(v_row.partner_id) then
      v_allowed := true;
    end if;
  elsif v_from = 'picked_up' and p_to_status = 'closed' then
    if v_row.partner_id is not null
       and public.is_sos_partner_member(v_row.partner_id) then
      v_allowed := true;
    end if;
  end if;

  if not v_allowed then
    raise exception 'stray report transition % → % not allowed', v_from, p_to_status
      using errcode = '42501';
  end if;

  if p_to_status = 'assigned' then
    v_partner := coalesce(p_partner_id, v_row.partner_id);
    if v_partner is null then
      raise exception 'partner_id required when assigning' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.sos_partners sp
      where sp.id = v_partner
        and sp.deleted_at is null
        and sp.is_active = true
        and sp.is_verified = true
    ) then
      raise exception 'partner must be verified and active' using errcode = 'P0001';
    end if;
  end if;

  update public.stray_reports r
  set
    status = p_to_status,
    partner_id = case
      when p_to_status = 'assigned' then coalesce(p_partner_id, r.partner_id)
      else r.partner_id
    end,
    assigned_at = case
      when p_to_status = 'assigned' and r.assigned_at is null
        then timezone('utc', now())
      else r.assigned_at
    end,
    picked_up_at = case
      when p_to_status = 'picked_up' and r.picked_up_at is null
        then timezone('utc', now())
      else r.picked_up_at
    end,
    closed_at = case
      when p_to_status = 'closed' and r.closed_at is null
        then timezone('utc', now())
      else r.closed_at
    end,
    updated_at = timezone('utc', now())
  where r.id = p_report_id
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.transition_stray_report(
  uuid,
  public.stray_report_status,
  uuid
) to authenticated;

-- -----------------------------------------------------------------------------
-- Adoption decisions
-- -----------------------------------------------------------------------------

create or replace function public.decide_adoption_application(
  p_application_id uuid,
  p_status public.adoption_application_status,
  p_reason text default null
)
returns public.adoption_applications
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_app public.adoption_applications%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_status not in ('approved', 'rejected') then
    raise exception 'status must be approved or rejected' using errcode = 'P0001';
  end if;

  select * into v_app
  from public.adoption_applications a
  where a.id = p_application_id
    and a.deleted_at is null
  for update;

  if not found then
    raise exception 'application not found' using errcode = 'P0001';
  end if;

  if not public.is_staff()
     and not public.is_provider_member(v_app.provider_id) then
    raise exception 'not a provider member' using errcode = '42501';
  end if;

  if v_app.status not in ('new', 'reviewing') then
    raise exception 'application is not open' using errcode = 'P0001';
  end if;

  if p_status = 'rejected'
     and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reject reason required' using errcode = 'P0001';
  end if;

  update public.adoption_applications
  set status = p_status,
      reject_reason = case
        when p_status = 'rejected' then trim(p_reason)
        else reject_reason
      end,
      updated_at = timezone('utc', now())
  where id = v_app.id
  returning * into v_app;

  if p_status = 'approved' then
    update public.adoption_pets
    set status = 'pending',
        updated_at = timezone('utc', now())
    where id = v_app.adoption_pet_id
      and deleted_at is null;

    update public.adoption_applications
    set status = 'rejected',
        reject_reason = coalesce(
          nullif(trim(reject_reason), ''),
          'Another application was approved'
        ),
        updated_at = timezone('utc', now())
    where adoption_pet_id = v_app.adoption_pet_id
      and id <> v_app.id
      and deleted_at is null
      and status in ('new', 'reviewing');
  end if;

  return v_app;
end;
$$;

grant execute on function public.decide_adoption_application(
  uuid,
  public.adoption_application_status,
  text
) to authenticated;

-- -----------------------------------------------------------------------------
-- Lost & found share counter
-- -----------------------------------------------------------------------------

create or replace function public.increment_lost_found_share(p_post_id uuid)
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int;
begin
  perform set_config('petze.allow_share_increment', 'on', true);

  update public.lost_found_posts
  set share_count = share_count + 1,
      updated_at = timezone('utc', now())
  where id = p_post_id
    and deleted_at is null
    and status <> 'hidden'
  returning share_count into v_count;

  if v_count is null then
    raise exception 'lost & found post not found' using errcode = 'P0001';
  end if;

  return v_count;
end;
$$;

grant execute on function public.increment_lost_found_share(uuid) to authenticated, anon;
