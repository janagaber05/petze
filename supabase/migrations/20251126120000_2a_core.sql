-- =============================================================================
-- Phase 2a — Core schema
-- enums, countries, cities, profiles (+ auth.users trigger), addresses,
-- breeds, pets + pet sub-tables
-- RLS policies: Phase 2f. Seed: Phase 2g.
-- =============================================================================

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Sets updated_at to UTC now() on row update.';

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.app_role as enum (
  'customer',
  'vendor',
  'service_provider',
  'moderator',
  'admin'
);

create type public.app_locale as enum ('en', 'ar');

create type public.address_label as enum ('home', 'work', 'other');

create type public.pet_species as enum ('dog', 'cat', 'bird', 'other');

create type public.pet_gender as enum ('male', 'female', 'unknown');

-- Used by view pet_vaccinations_v (status is computed, not stored)
create type public.vaccination_status as enum ('due', 'done', 'overdue');

create type public.medical_record_type as enum (
  'vaccination',
  'check_up',
  'surgery',
  'illness',
  'other'
);

create type public.pet_document_type as enum ('pdf', 'image', 'other');

-- -----------------------------------------------------------------------------
-- Geography: countries + cities
-- -----------------------------------------------------------------------------

create table public.countries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, -- ISO 3166-1 alpha-2, e.g. EG
  name_en text not null,
  name_ar text not null,
  currency_code char(3) not null default 'EGP',
  phone_code text not null default '+20',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create trigger countries_set_updated_at
  before update on public.countries
  for each row execute function public.set_updated_at();

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references public.countries (id),
  slug text not null, -- e.g. maadi, giza (matches src/utils/areas.js ids)
  name_en text not null,
  name_ar text not null,
  -- Representative point for the area (nearest-search / maps)
  location geography(point, 4326),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (country_id, slug)
);

create index cities_country_id_idx on public.cities (country_id);
create index cities_location_gix on public.cities using gist (location);
create index cities_slug_idx on public.cities (slug);

create trigger cities_set_updated_at
  before update on public.cities
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- ALWAYS starts as customer. Elevated only via public.admin_set_role().
  role public.app_role not null default 'customer',
  -- Signup intent only (user-controlled meta). Never grants privileges by itself.
  requested_role public.app_role
    check (
      requested_role is null
      or requested_role in ('vendor'::public.app_role, 'service_provider'::public.app_role)
    ),
  first_name text,
  last_name text,
  display_name text,
  phone text,
  email text,
  avatar_url text,
  city_id uuid references public.cities (id),
  locale public.app_locale not null default 'en',
  is_verified boolean not null default false,
  -- Onboarding flags (customer app)
  language_chosen boolean not null default false,
  welcome_done boolean not null default false,
  onboarding_done boolean not null default false,
  location_allowed boolean,
  notifications_allowed boolean,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index profiles_role_idx on public.profiles (role);
create index profiles_requested_role_idx on public.profiles (requested_role)
  where requested_role is not null;
create index profiles_city_id_idx on public.profiles (city_id);
create index profiles_phone_idx on public.profiles (phone);
create index profiles_email_idx on public.profiles (email);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- True when the JWT belongs to a non-deleted admin profile.
create or replace function public.is_admin()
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
      and p.role = 'admin'
      and p.deleted_at is null
  );
$$;

comment on function public.is_admin() is
  'SECURITY DEFINER helper: current auth.uid() has profiles.role = admin.';

-- Reject client updates to privileged columns unless caller is admin (or service_role).
-- 2f NOTE: also lock these columns via RLS (no UPDATE of role / requested_role / is_verified
-- for non-admins). This trigger is defense-in-depth.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
as $$
begin
  -- service_role (migrations, seeds, Edge Functions using service key)
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.requested_role is distinct from old.requested_role
     or new.is_verified is distinct from old.is_verified then
    if not public.is_admin() then
      raise exception 'profiles.role, requested_role, and is_verified can only be changed by an admin'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_protect_privileged_columns
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- Admin-only role elevation (e.g. after verification approval).
create or replace function public.admin_set_role(
  p_profile_id uuid,
  p_role public.app_role
)
returns public.profiles
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.profiles;
begin
  if not public.is_admin() then
    raise exception 'admin_set_role: admin role required'
      using errcode = '42501';
  end if;

  update public.profiles
  set
    role = p_role,
    -- Clear signup intent once a real role is assigned
    requested_role = case
      when p_role in ('vendor'::public.app_role, 'service_provider'::public.app_role)
        then null
      else requested_role
    end,
    updated_at = timezone('utc', now())
  where id = p_profile_id
    and deleted_at is null
  returning * into v_row;

  if v_row.id is null then
    raise exception 'admin_set_role: profile % not found', p_profile_id
      using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

comment on function public.admin_set_role(uuid, public.app_role) is
  'SECURITY DEFINER. Only admins may change profiles.role (after verification, etc.).';

revoke all on function public.admin_set_role(uuid, public.app_role) from public;
grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;

-- Create a profile row whenever a new auth user signs up.
-- SECURITY: role is ALWAYS customer. requested_role may mirror signup intent only.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_first text;
  v_last text;
  v_phone text;
  v_email text;
  v_locale public.app_locale := 'en';
  v_requested public.app_role;
  v_requested_raw text;
begin
  v_first := nullif(new.raw_user_meta_data ->> 'first_name', '');
  v_last := nullif(new.raw_user_meta_data ->> 'last_name', '');
  v_phone := coalesce(nullif(new.phone, ''), nullif(new.raw_user_meta_data ->> 'phone', ''));
  v_email := nullif(new.email, '');

  if new.raw_user_meta_data ? 'locale' then
    begin
      v_locale := (new.raw_user_meta_data ->> 'locale')::public.app_locale;
    exception when others then
      v_locale := 'en';
    end;
  end if;

  -- Only accept vendor | service_provider as requested_role; ignore anything else (incl. admin).
  v_requested_raw := nullif(new.raw_user_meta_data ->> 'requested_role', '');
  if v_requested_raw in ('vendor', 'service_provider') then
    v_requested := v_requested_raw::public.app_role;
  else
    v_requested := null;
  end if;

  insert into public.profiles (
    id,
    role,
    requested_role,
    first_name,
    last_name,
    display_name,
    phone,
    email,
    locale
  )
  values (
    new.id,
    'customer', -- never from user meta
    v_requested,
    v_first,
    v_last,
    nullif(trim(both from coalesce(v_first, '') || ' ' || coalesce(v_last, '')), ''),
    v_phone,
    v_email,
    v_locale
  );

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates profiles row for each auth.users insert. role always customer; requested_role is signup intent only.';

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Addresses
-- -----------------------------------------------------------------------------

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  city_id uuid references public.cities (id),
  label public.address_label not null default 'home',
  street text,
  building text,
  floor text,
  apartment text,
  landmark text,
  phone text,
  is_default boolean not null default false,
  -- true when address is outside Order Now delivery zones (UI: outOfZone)
  out_of_zone boolean not null default false,
  location geography(point, 4326),
  map_image_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index addresses_profile_id_idx on public.addresses (profile_id);
create index addresses_city_id_idx on public.addresses (city_id);
create index addresses_location_gix on public.addresses using gist (location);
create index addresses_profile_default_idx
  on public.addresses (profile_id)
  where is_default = true and deleted_at is null;

create trigger addresses_set_updated_at
  before update on public.addresses
  for each row execute function public.set_updated_at();

-- At most one default address per profile (among non-deleted rows)
create unique index addresses_one_default_per_profile_uidx
  on public.addresses (profile_id)
  where is_default = true and deleted_at is null;

-- -----------------------------------------------------------------------------
-- Breeds (seed later from src/data/breeds.js)
-- -----------------------------------------------------------------------------

create table public.breeds (
  id uuid primary key default gen_random_uuid(),
  species public.pet_species not null,
  slug text not null,
  name_en text not null,
  name_ar text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (species, slug)
);

create index breeds_species_idx on public.breeds (species);
create index breeds_slug_idx on public.breeds (slug);

create trigger breeds_set_updated_at
  before update on public.breeds
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Pets (Pet Profile Hub)
-- -----------------------------------------------------------------------------

create table public.pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  -- Optional stable slug for seed parity with mock ids (luna, max)
  slug text,
  name text not null,
  species public.pet_species not null default 'dog',
  breed_id uuid references public.breeds (id),
  -- Free-text when breed is mixed/unknown / not in breeds catalog
  breed_other text,
  gender public.pet_gender not null default 'unknown',
  birth_date date,
  color text,
  is_neutered boolean not null default false,
  has_microchip boolean not null default false,
  microchip_number text,
  photo_url text,
  avatar_url text,
  bio_en text,
  bio_ar text,
  personality text[] not null default '{}',
  city_id uuid references public.cities (id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (owner_id, slug)
);

create index pets_owner_id_idx on public.pets (owner_id);
create index pets_species_idx on public.pets (species);
create index pets_breed_id_idx on public.pets (breed_id);
create index pets_city_id_idx on public.pets (city_id);
create index pets_slug_idx on public.pets (slug);

create trigger pets_set_updated_at
  before update on public.pets
  for each row execute function public.set_updated_at();

-- Allergies (e.g. Chicken, Pollen)
create table public.pet_allergies (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  name_en text not null,
  name_ar text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_allergies_pet_id_idx on public.pet_allergies (pet_id);

create trigger pet_allergies_set_updated_at
  before update on public.pet_allergies
  for each row execute function public.set_updated_at();

-- Conditions (e.g. Seasonal allergies)
create table public.pet_conditions (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  name_en text not null,
  name_ar text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_conditions_pet_id_idx on public.pet_conditions (pet_id);

create trigger pet_conditions_set_updated_at
  before update on public.pet_conditions
  for each row execute function public.set_updated_at();

-- Vaccinations (status is computed in pet_vaccinations_v — not stored)
create table public.pet_vaccinations (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  name_en text not null,
  name_ar text,
  administered_on date,
  due_on date,
  vet_name text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_vaccinations_pet_id_idx on public.pet_vaccinations (pet_id);
create index pet_vaccinations_due_on_idx on public.pet_vaccinations (due_on);

create trigger pet_vaccinations_set_updated_at
  before update on public.pet_vaccinations
  for each row execute function public.set_updated_at();

create or replace view public.pet_vaccinations_v
with (security_invoker = true)
as
select
  v.id,
  v.pet_id,
  v.name_en,
  v.name_ar,
  v.administered_on,
  v.due_on,
  v.vet_name,
  v.notes,
  v.created_at,
  v.updated_at,
  v.deleted_at,
  case
    when v.administered_on is not null then 'done'::public.vaccination_status
    when v.due_on is not null and v.due_on < current_date then 'overdue'::public.vaccination_status
    else 'due'::public.vaccination_status
  end as status
from public.pet_vaccinations v;

comment on view public.pet_vaccinations_v is
  'Vaccinations with computed status: done | overdue | due.';

-- Weight history — store grams (integer) to avoid float drift; UI maps to "18 kg"
create table public.pet_weights (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  recorded_on date not null,
  weight_grams int not null check (weight_grams > 0),
  note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_weights_pet_id_idx on public.pet_weights (pet_id);
create index pet_weights_recorded_on_idx on public.pet_weights (pet_id, recorded_on desc);

create trigger pet_weights_set_updated_at
  before update on public.pet_weights
  for each row execute function public.set_updated_at();

-- Medical history / visit notes
create table public.pet_medical_history (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  record_type public.medical_record_type not null default 'other',
  occurred_on date,
  vet_name text,
  note_en text,
  note_ar text,
  is_verified boolean not null default false,
  -- TODO(2d): add FK → public.service_providers(id) once that table exists
  verified_by_provider_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_medical_history_pet_id_idx on public.pet_medical_history (pet_id);
create index pet_medical_history_occurred_on_idx
  on public.pet_medical_history (pet_id, occurred_on desc);
create index pet_medical_history_verified_by_provider_id_idx
  on public.pet_medical_history (verified_by_provider_id)
  where verified_by_provider_id is not null;

create trigger pet_medical_history_set_updated_at
  before update on public.pet_medical_history
  for each row execute function public.set_updated_at();

-- Documents (vaccination card, certificates) — file URLs point at R2
create table public.pet_documents (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  title_en text not null,
  title_ar text,
  doc_type public.pet_document_type not null default 'pdf',
  file_url text not null,
  preview_url text,
  issued_on date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index pet_documents_pet_id_idx on public.pet_documents (pet_id);

create trigger pet_documents_set_updated_at
  before update on public.pet_documents
  for each row execute function public.set_updated_at();
