-- =============================================================================
-- Phase 2e — Engagement, trust, finance, CMS
-- chat, reviews (+ rating triggers), verifications (role upgrades),
-- reports/moderation, wallet, payouts/commissions, refunds,
-- notifications, broadcasts, CMS banners, audit log
--
-- Note: profiles.role elevation happens ONLY via admin_set_role /
-- decide_verification (staff). Never from client UPDATE.
-- RLS: 2f. Seed: 2g.
-- =============================================================================

-- role / requested_role: only via admin_set_role (GUC). is_verified: staff.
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

  if new.is_verified is distinct from old.is_verified
     and not public.is_staff() then
    raise exception 'profiles.is_verified can only be changed by staff'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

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
  v_uid uuid := auth.uid();
  v_row public.profiles;
  v_current public.app_role;
begin
  if not public.is_staff() then
    raise exception 'admin_set_role: staff role required'
      using errcode = '42501';
  end if;

  if p_profile_id is not distinct from v_uid then
    raise exception 'admin_set_role: cannot change your own role'
      using errcode = '42501';
  end if;

  select role into v_current
  from public.profiles
  where id = p_profile_id
    and deleted_at is null;

  if v_current is null then
    raise exception 'admin_set_role: profile % not found', p_profile_id
      using errcode = 'P0002';
  end if;

  -- Moderators: only customer/vendor/service_provider, never touch staff accounts
  if not public.is_admin() then
    if p_role not in (
      'customer'::public.app_role,
      'vendor'::public.app_role,
      'service_provider'::public.app_role
    ) then
      raise exception 'moderators may only assign customer/vendor/service_provider'
        using errcode = '42501';
    end if;
    if v_current in ('admin'::public.app_role, 'moderator'::public.app_role) then
      raise exception 'moderators cannot change admin/moderator accounts'
        using errcode = '42501';
    end if;
  end if;

  perform set_config('petze.allow_role_change', 'on', true);

  update public.profiles
  set
    role = p_role,
    requested_role = case
      when p_role in ('vendor'::public.app_role, 'service_provider'::public.app_role)
        then null
      else requested_role
    end,
    updated_at = timezone('utc', now())
  where id = p_profile_id
    and deleted_at is null
  returning * into v_row;

  perform public.write_audit_log(
    'role.set',
    'profile',
    p_profile_id,
    format('%s → %s', v_current, p_role),
    jsonb_build_object('from', v_current, 'to', p_role)
  );

  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- Extend stores / kennels with rating aggregates (reviews trigger)
-- -----------------------------------------------------------------------------

-- Session flag set by recompute_target_rating (must exist before rating guards)
create or replace function public.allow_rating_update()
returns boolean
language sql
stable
as $$
  select coalesce(current_setting('petze.allow_rating_update', true), '') = 'on';
$$;

alter table public.stores
  add column if not exists rating_avg numeric(3, 2) not null default 0
    check (rating_avg >= 0 and rating_avg <= 5),
  add column if not exists rating_count int not null default 0
    check (rating_count >= 0);

create or replace function public.protect_store_rating_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role()
     or public.is_staff()
     or public.allow_rating_update() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.rating_avg := 0;
    new.rating_count := 0;
  elsif new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count then
    raise exception 'stores ratings are system-managed (reviews trigger)'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger stores_protect_rating_columns
  before insert or update on public.stores
  for each row execute function public.protect_store_rating_columns();

alter table public.kennels
  add column if not exists rating_avg numeric(3, 2) not null default 0
    check (rating_avg >= 0 and rating_avg <= 5),
  add column if not exists rating_count int not null default 0
    check (rating_count >= 0);

create or replace function public.protect_kennel_rating_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role()
     or public.is_staff()
     or public.allow_rating_update() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.rating_avg := 0;
    new.rating_count := 0;
  elsif new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count then
    raise exception 'kennels ratings are system-managed (reviews trigger)'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger kennels_protect_rating_columns
  before insert or update on public.kennels
  for each row execute function public.protect_kennel_rating_columns();

-- Allow system rating updates on providers / places (created in 2d)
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
    if (new.rating_avg is distinct from old.rating_avg
        or new.rating_count is distinct from old.rating_count)
       and not public.allow_rating_update() then
      raise exception 'service_providers ratings are system-managed (2e reviews trigger)'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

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
    if (new.rating_avg is distinct from old.rating_avg
        or new.rating_count is distinct from old.rating_count)
       and not public.is_staff()
       and not public.allow_rating_update() then
      raise exception 'places.rating_* is system-managed' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.chat_category as enum (
  'sale',
  'adoption',
  'swap',
  'support',
  'other'
);

create type public.message_type as enum (
  'text',
  'photo',
  'location',
  'offer',
  'system'
);

create type public.review_target_type as enum (
  'provider',
  'store',
  'place',
  'kennel'
);

create type public.verification_kind as enum (
  'vendor',
  'provider',
  'kennel',
  'pharmacist',
  'sos_partner'
);

create type public.verification_status as enum (
  'pending',
  'approved',
  'rejected',
  'withdrawn'
);

create type public.report_target_type as enum (
  'listing',
  'lost_found',
  'review',
  'chat',
  'user',
  'store',
  'provider',
  'order',
  'place'
);

create type public.report_status as enum (
  'new',
  'in_review',
  'resolved',
  'dismissed'
);

create type public.wallet_tx_type as enum (
  'topup',
  'payment',
  'refund',
  'cashback',
  'adjustment',
  'payout_hold'
);

create type public.payout_status as enum (
  'requested',
  'vendor_owes', -- net negative: cash commission invoice (vendor owes platform)
  'approved',
  'on_hold',
  'paid',
  'rejected'
);

create type public.refund_status as enum (
  'requested',
  'approved',
  'rejected',
  'completed'
);

create type public.refund_destination as enum (
  'wallet',
  'original',
  'manual'
);

create type public.notification_channel as enum (
  'in_app',
  'push',
  'sms',
  'email'
);

create type public.broadcast_status as enum (
  'draft',
  'scheduled',
  'sent',
  'cancelled'
);

create type public.cms_banner_placement as enum (
  'home',
  'market',
  'orders',
  'sos',
  'lost_found'
);

-- -----------------------------------------------------------------------------
-- Chat
-- -----------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings (id),
  store_id uuid references public.stores (id),
  provider_id uuid references public.service_providers (id),
  category public.chat_category not null default 'other',
  last_message_at timestamptz,
  last_message_preview text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index conversations_listing_id_idx on public.conversations (listing_id);
create index conversations_last_message_at_idx
  on public.conversations (last_message_at desc nulls last);

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table public.conversation_participants (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  is_muted boolean not null default false,
  is_archived boolean not null default false,
  is_blocked boolean not null default false,
  last_read_at timestamptz,
  unread_count int not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz,
  unique (conversation_id, profile_id)
);

create index conversation_participants_profile_id_idx
  on public.conversation_participants (profile_id)
  where deleted_at is null;

create trigger conversation_participants_set_updated_at
  before update on public.conversation_participants
  for each row execute function public.set_updated_at();

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id),
  message_type public.message_type not null default 'text',
  body text,
  photo_url text,
  -- offer / location payloads
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index messages_conversation_id_idx
  on public.messages (conversation_id, created_at);
create index messages_sender_id_idx on public.messages (sender_id);

create trigger messages_set_updated_at
  before update on public.messages
  for each row execute function public.set_updated_at();

-- Keep conversation preview / unread counters in sync
create or replace function public.after_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_preview = left(coalesce(new.body, new.message_type::text), 200),
      updated_at = timezone('utc', now())
  where id = new.conversation_id;

  update public.conversation_participants
  set unread_count = unread_count + 1,
      updated_at = timezone('utc', now())
  where conversation_id = new.conversation_id
    and deleted_at is null
    and (new.sender_id is null or profile_id is distinct from new.sender_id);

  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.after_message_insert();

-- -----------------------------------------------------------------------------
-- Reviews
-- -----------------------------------------------------------------------------

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  target_type public.review_target_type not null,
  target_id uuid not null,
  author_id uuid not null references public.profiles (id),
  order_id uuid references public.orders (id),
  rating int not null check (rating between 1 and 5),
  body text,
  tags text[] not null default '{}',
  photo_urls text[] not null default '{}',
  is_anonymous boolean not null default false,
  is_hidden boolean not null default false,
  reply_text text,
  reply_by uuid references public.profiles (id),
  replied_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index reviews_target_idx on public.reviews (target_type, target_id)
  where deleted_at is null and is_hidden = false;
create index reviews_author_id_idx on public.reviews (author_id);
create unique index reviews_one_per_author_target_uidx
  on public.reviews (author_id, target_type, target_id)
  where deleted_at is null;

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

create or replace function public.recompute_target_rating(
  p_type public.review_target_type,
  p_target_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_avg numeric(3, 2);
  v_count int;
begin
  -- Allow trust-column guards to accept system rating writes
  perform set_config('petze.allow_rating_update', 'on', true);

  select
    coalesce(round(avg(r.rating)::numeric, 2), 0),
    count(*)::int
  into v_avg, v_count
  from public.reviews r
  where r.target_type = p_type
    and r.target_id = p_target_id
    and r.deleted_at is null
    and r.is_hidden = false;

  if p_type = 'provider' then
    update public.service_providers
    set rating_avg = v_avg,
        rating_count = v_count,
        updated_at = timezone('utc', now())
    where id = p_target_id;
  elsif p_type = 'store' then
    update public.stores
    set rating_avg = v_avg,
        rating_count = v_count,
        updated_at = timezone('utc', now())
    where id = p_target_id;
  elsif p_type = 'place' then
    update public.places
    set rating_avg = v_avg,
        rating_count = v_count,
        updated_at = timezone('utc', now())
    where id = p_target_id;
  elsif p_type = 'kennel' then
    update public.kennels
    set rating_avg = v_avg,
        rating_count = v_count,
        updated_at = timezone('utc', now())
    where id = p_target_id;
  end if;
end;
$$;

create or replace function public.reviews_refresh_ratings()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_target_rating(old.target_type, old.target_id);
    return old;
  end if;

  perform public.recompute_target_rating(new.target_type, new.target_id);

  if tg_op = 'UPDATE'
     and (
       old.target_type is distinct from new.target_type
       or old.target_id is distinct from new.target_id
     ) then
    perform public.recompute_target_rating(old.target_type, old.target_id);
  end if;

  return new;
end;
$$;

create trigger reviews_refresh_ratings
  after insert or update of rating, is_hidden, deleted_at, target_type, target_id
          or delete
  on public.reviews
  for each row execute function public.reviews_refresh_ratings();

-- reply_* : target members only; is_hidden : staff; author edits rating/body only
create or replace function public.protect_review_columns()
returns trigger
language plpgsql
as $$
declare
  v_uid uuid := auth.uid();
  v_is_target_member boolean := false;
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(current_setting('petze.allow_review_insert', true), '') is distinct from 'on'
       and not public.is_staff() then
      raise exception 'reviews: use create_review()' using errcode = '42501';
    end if;
    if new.is_hidden is true and not public.is_staff() then
      raise exception 'reviews.is_hidden staff only' using errcode = '42501';
    end if;
    if new.reply_text is not null or new.reply_by is not null or new.replied_at is not null then
      raise exception 'cannot set reply on insert' using errcode = '42501';
    end if;
    return new;
  end if;

  -- membership of target
  if new.target_type = 'store' then
    v_is_target_member := public.is_store_member(new.target_id);
  elsif new.target_type = 'provider' then
    v_is_target_member := public.is_provider_member(new.target_id);
  elsif new.target_type = 'kennel' then
    v_is_target_member := exists (
      select 1 from public.kennels k
      where k.id = new.target_id and k.owner_id = v_uid and k.deleted_at is null
    );
  end if;

  if new.is_hidden is distinct from old.is_hidden and not public.is_staff() then
    raise exception 'reviews.is_hidden staff only' using errcode = '42501';
  end if;

  if new.reply_text is distinct from old.reply_text
     or new.reply_by is distinct from old.reply_by
     or new.replied_at is distinct from old.replied_at then
    if not public.is_staff() and not v_is_target_member then
      raise exception 'only target members may reply' using errcode = '42501';
    end if;
  end if;

  if (new.rating is distinct from old.rating
      or new.body is distinct from old.body
      or new.tags is distinct from old.tags
      or new.photo_urls is distinct from old.photo_urls
      or new.is_anonymous is distinct from old.is_anonymous)
     and new.author_id is distinct from v_uid
     and not public.is_staff() then
    raise exception 'only the author may edit review content' using errcode = '42501';
  end if;

  if new.author_id is distinct from old.author_id
     or new.target_type is distinct from old.target_type
     or new.target_id is distinct from old.target_id
     or new.order_id is distinct from old.order_id then
    if not public.is_staff() then
      raise exception 'cannot reassign review target/author' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger reviews_protect_columns
  before insert or update on public.reviews
  for each row execute function public.protect_review_columns();

-- -----------------------------------------------------------------------------
-- Verifications (customer → vendor / provider / kennel / pharmacist / SOS)
-- -----------------------------------------------------------------------------

create table public.verification_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles (id),
  kind public.verification_kind not null,
  -- subtype mirrors store_type / provider_type / etc. as text for flexibility
  subtype text,
  business_name text not null,
  contact_name text,
  email text,
  phone text,
  area_label text,
  address_line text,
  status public.verification_status not null default 'pending',
  -- Linked entity once approved (nullable until then)
  store_id uuid references public.stores (id),
  provider_id uuid references public.service_providers (id),
  kennel_id uuid references public.kennels (id),
  pharmacist_id uuid references public.pharmacists (id),
  sos_partner_id uuid references public.sos_partners (id),
  reject_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index verification_applications_applicant_id_idx
  on public.verification_applications (applicant_id);
create index verification_applications_status_kind_idx
  on public.verification_applications (status, kind);
create index verification_applications_pending_idx
  on public.verification_applications (created_at desc)
  where status = 'pending' and deleted_at is null;

create trigger verification_applications_set_updated_at
  before update on public.verification_applications
  for each row execute function public.set_updated_at();

create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.verification_applications (id)
    on delete cascade,
  name text not null,
  doc_type text, -- PDF / JPG / …
  file_url text not null, -- R2
  expires_on date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index verification_documents_application_id_idx
  on public.verification_documents (application_id);

create trigger verification_documents_set_updated_at
  before update on public.verification_documents
  for each row execute function public.set_updated_at();

-- Staff decides verification; on approve elevates role via admin_set_role
create or replace function public.decide_verification(
  p_application_id uuid,
  p_status public.verification_status,
  p_reason text default null
)
returns public.verification_applications
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_app public.verification_applications%rowtype;
  v_role public.app_role;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_status not in ('approved', 'rejected') then
    raise exception 'status must be approved or rejected' using errcode = 'P0001';
  end if;

  select * into v_app
  from public.verification_applications a
  where a.id = p_application_id
    and a.deleted_at is null
  for update;

  if not found then
    raise exception 'application not found' using errcode = 'P0001';
  end if;

  if v_app.status <> 'pending' then
    raise exception 'application is not pending' using errcode = 'P0001';
  end if;

  if p_status = 'rejected'
     and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reject reason required' using errcode = 'P0001';
  end if;

  update public.verification_applications
  set status = p_status,
      reject_reason = case when p_status = 'rejected' then trim(p_reason) else null end,
      reviewed_by = v_uid,
      reviewed_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  where id = v_app.id
  returning * into v_app;

  if p_status = 'approved' then
    -- Elevate profile role for vendor/provider signup intents
    v_role := case v_app.kind
      when 'vendor' then 'vendor'::public.app_role
      when 'provider' then 'service_provider'::public.app_role
      when 'kennel' then 'vendor'::public.app_role
      else null
    end;

    if v_role is not null then
      perform public.admin_set_role(v_app.applicant_id, v_role);
    end if;

    -- Mark linked entities verified when already created
    if v_app.store_id is not null then
      update public.stores
      set is_verified = true, updated_at = timezone('utc', now())
      where id = v_app.store_id;
    end if;
    if v_app.provider_id is not null then
      update public.service_providers
      set is_verified = true, updated_at = timezone('utc', now())
      where id = v_app.provider_id;
    end if;
    if v_app.kennel_id is not null then
      update public.kennels
      set is_verified = true, updated_at = timezone('utc', now())
      where id = v_app.kennel_id;
    end if;
    if v_app.pharmacist_id is not null then
      update public.pharmacists
      set is_license_verified = true, updated_at = timezone('utc', now())
      where id = v_app.pharmacist_id;
    end if;
    if v_app.sos_partner_id is not null then
      update public.sos_partners
      set is_verified = true, updated_at = timezone('utc', now())
      where id = v_app.sos_partner_id;
    end if;
  end if;

  perform public.write_audit_log(
    case when p_status = 'approved' then 'verification.approve' else 'verification.reject' end,
    'verification',
    v_app.id,
    p_reason,
    jsonb_build_object('kind', v_app.kind, 'status', p_status)
  );

  return v_app;
end;
$$;

grant execute on function public.decide_verification(
  uuid, public.verification_status, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- Reports / moderation
-- -----------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id),
  target_type public.report_target_type not null,
  target_id uuid not null,
  reason text not null,
  note text,
  -- Denormalized snapshot for admin UI
  snapshot jsonb not null default '{}'::jsonb,
  status public.report_status not null default 'new',
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index reports_status_idx on public.reports (status, created_at desc);
create index reports_target_idx on public.reports (target_type, target_id);
create index reports_reporter_id_idx on public.reports (reporter_id);

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports (id),
  actor_id uuid not null references public.profiles (id),
  action text not null, -- warn / suspend / ban / hide / dismiss / …
  target_type public.report_target_type,
  target_id uuid,
  note text,
  created_at timestamptz not null default timezone('utc', now())
);

create index moderation_actions_report_id_idx on public.moderation_actions (report_id);
create index moderation_actions_created_at_idx
  on public.moderation_actions (created_at desc);

-- -----------------------------------------------------------------------------
-- Wallet
-- -----------------------------------------------------------------------------

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  balance_amount int not null default 0 check (balance_amount >= 0),
  currency char(3) not null default 'EGP',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create trigger wallets_set_updated_at
  before update on public.wallets
  for each row execute function public.set_updated_at();

create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets (id) on delete cascade,
  tx_type public.wallet_tx_type not null,
  amount int not null, -- signed minor units (+ credit, − debit)
  balance_after int not null check (balance_after >= 0),
  currency char(3) not null default 'EGP',
  title_en text,
  title_ar text,
  reference_type text, -- order / refund / payout / …
  reference_id uuid,
  created_at timestamptz not null default timezone('utc', now())
);

create index wallet_transactions_wallet_id_idx
  on public.wallet_transactions (wallet_id, created_at desc);
create index wallet_transactions_reference_idx
  on public.wallet_transactions (reference_type, reference_id);

create or replace function public.ensure_wallet(p_profile_id uuid)
returns public.wallets
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.wallets%rowtype;
begin
  select * into v_row from public.wallets where profile_id = p_profile_id;
  if found then
    return v_row;
  end if;

  insert into public.wallets (profile_id)
  values (p_profile_id)
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.apply_wallet_delta(
  p_profile_id uuid,
  p_amount int,
  p_tx_type public.wallet_tx_type,
  p_title_en text default null,
  p_title_ar text default null,
  p_reference_type text default null,
  p_reference_id uuid default null
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_wallet public.wallets%rowtype;
  v_tx public.wallet_transactions%rowtype;
  v_next int;
begin
  v_wallet := public.ensure_wallet(p_profile_id);

  select * into v_wallet
  from public.wallets w
  where w.id = v_wallet.id
  for update;

  v_next := v_wallet.balance_amount + p_amount;
  if v_next < 0 then
    raise exception 'insufficient wallet balance' using errcode = 'P0001';
  end if;

  update public.wallets
  set balance_amount = v_next,
      updated_at = timezone('utc', now())
  where id = v_wallet.id;

  insert into public.wallet_transactions (
    wallet_id, tx_type, amount, balance_after, currency,
    title_en, title_ar, reference_type, reference_id
  )
  values (
    v_wallet.id, p_tx_type, p_amount, v_next, v_wallet.currency,
    p_title_en, p_title_ar, p_reference_type, p_reference_id
  )
  returning * into v_tx;

  return v_tx;
end;
$$;

-- Auto-create wallet when profile is created
create or replace function public.profiles_ensure_wallet()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public.ensure_wallet(new.id);
  return new;
end;
$$;

create trigger profiles_ensure_wallet
  after insert on public.profiles
  for each row execute function public.profiles_ensure_wallet();

-- -----------------------------------------------------------------------------
-- Platform fees / commissions / payouts
-- -----------------------------------------------------------------------------

create table public.platform_fee_settings (
  id uuid primary key default gen_random_uuid(),
  service_fee_amount int not null default 500 check (service_fee_amount >= 0),
  delivery_fee_default_amount int not null default 1500 check (delivery_fee_default_amount >= 0),
  currency char(3) not null default 'EGP',
  -- percent commission by store_type key
  commission_by_type jsonb not null default
    '{"pet_store":12,"pet_kitchen":12,"pharmacy":10,"kennel":8}'::jsonb,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger platform_fee_settings_set_updated_at
  before update on public.platform_fee_settings
  for each row execute function public.set_updated_at();

-- Per-store commission override (null = use platform default)
create table public.store_commission_overrides (
  store_id uuid primary key references public.stores (id) on delete cascade,
  commission_percent numeric(5, 2) not null
    check (commission_percent >= 0 and commission_percent <= 100),
  note text,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger store_commission_overrides_set_updated_at
  before update on public.store_commission_overrides
  for each row execute function public.set_updated_at();

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id),
  status public.payout_status not null default 'requested',
  period_start date,
  period_end date,
  period_label text,
  orders_count int not null default 0 check (orders_count >= 0),
  gross_amount int not null default 0 check (gross_amount >= 0),
  commission_amount int not null default 0 check (commission_amount >= 0),
  refunds_amount int not null default 0 check (refunds_amount >= 0),
  net_amount int not null default 0,
  -- Breakdown: online (card/wallet) vs cash
  online_gross int not null default 0 check (online_gross >= 0),
  cash_gross int not null default 0 check (cash_gross >= 0),
  cash_commission_owed int not null default 0 check (cash_commission_owed >= 0),
  currency char(3) not null default 'EGP',
  bank_last4 text,
  reference text,
  hold_reason text,
  requested_by uuid references public.profiles (id),
  reviewed_by uuid references public.profiles (id),
  paid_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index payouts_store_id_idx on public.payouts (store_id, created_at desc);
create index payouts_status_idx on public.payouts (status);

create trigger payouts_set_updated_at
  before update on public.payouts
  for each row execute function public.set_updated_at();

create table public.payout_orders (
  payout_id uuid not null references public.payouts (id) on delete cascade,
  order_id uuid not null references public.orders (id),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (payout_id, order_id)
);

-- One active (non-rejected) payout per order — enforced in request_payout;
-- rejected payouts release rows in decide_payout.

create index payout_orders_order_id_idx on public.payout_orders (order_id);

-- Amount columns locked after insert (staff status/reference updates only)
create or replace function public.protect_payout_amount_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.orders_count is distinct from old.orders_count
       or new.gross_amount is distinct from old.gross_amount
       or new.commission_amount is distinct from old.commission_amount
       or new.refunds_amount is distinct from old.refunds_amount
       or new.net_amount is distinct from old.net_amount
       or new.online_gross is distinct from old.online_gross
       or new.cash_gross is distinct from old.cash_gross
       or new.cash_commission_owed is distinct from old.cash_commission_owed
       or new.store_id is distinct from old.store_id
       or new.period_start is distinct from old.period_start
       or new.period_end is distinct from old.period_end then
      if coalesce(current_setting('petze.allow_payout_amounts', true), '') is distinct from 'on' then
        raise exception 'payout amount columns are locked' using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create trigger payouts_protect_amount_columns
  before update on public.payouts
  for each row execute function public.protect_payout_amount_columns();

-- -----------------------------------------------------------------------------
-- Refunds (separate from order status — 2c terminals stay delivered/cancelled)
-- -----------------------------------------------------------------------------

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  order_issue_id uuid references public.order_issues (id),
  requested_by uuid references public.profiles (id),
  amount int not null check (amount > 0),
  currency char(3) not null default 'EGP',
  status public.refund_status not null default 'requested',
  destination public.refund_destination not null default 'wallet',
  reason text,
  reject_reason text,
  processed_by uuid references public.profiles (id),
  processed_at timestamptz,
  wallet_tx_id uuid references public.wallet_transactions (id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index refunds_order_id_idx on public.refunds (order_id);
create index refunds_status_idx on public.refunds (status);

create trigger refunds_set_updated_at
  before update on public.refunds
  for each row execute function public.set_updated_at();

-- Block direct INSERT on refunds for clients — use request_refund
create or replace function public.protect_refunds_insert()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;
  if coalesce(current_setting('petze.allow_refund_insert', true), '') is distinct from 'on' then
    raise exception 'refunds: use request_refund()' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger refunds_protect_insert
  before insert on public.refunds
  for each row execute function public.protect_refunds_insert();

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  channel public.notification_channel not null default 'in_app',
  category text not null default 'general', -- orders / marketplace / health / …
  title_en text not null,
  title_ar text,
  body_en text,
  body_ar text,
  image_url text,
  link_path text,
  payload jsonb not null default '{}'::jsonb,
  is_urgent boolean not null default false,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index notifications_profile_id_idx
  on public.notifications (profile_id, created_at desc)
  where deleted_at is null;
create index notifications_unread_idx
  on public.notifications (profile_id)
  where is_read = false and deleted_at is null;

create trigger notifications_set_updated_at
  before update on public.notifications
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Broadcasts
-- -----------------------------------------------------------------------------

create table public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  title_en text not null,
  title_ar text,
  message_en text not null,
  message_ar text,
  audience text not null, -- all_users / vendors_kitchen / area_maadi / …
  audience_label text,
  audience_size int,
  link_path text,
  status public.broadcast_status not null default 'draft',
  scheduled_for timestamptz,
  sent_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index broadcasts_status_idx on public.broadcasts (status, created_at desc);

create trigger broadcasts_set_updated_at
  before update on public.broadcasts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- CMS banners (platform promos live in promotions scope=platform from 2c)
-- -----------------------------------------------------------------------------

create table public.cms_banners (
  id uuid primary key default gen_random_uuid(),
  placement public.cms_banner_placement not null default 'home',
  image_url text,
  title_en text,
  title_ar text,
  subtitle_en text,
  subtitle_ar text,
  cta_en text,
  cta_ar text,
  link_path text,
  sort_order int not null default 0,
  is_enabled boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create index cms_banners_placement_idx
  on public.cms_banners (placement, sort_order)
  where deleted_at is null and is_enabled = true;

create trigger cms_banners_set_updated_at
  before update on public.cms_banners
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Audit log (append-only)
-- -----------------------------------------------------------------------------

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  actor_label text, -- denormalized admin display name
  action text not null, -- e.g. report.dismiss, verification.approve
  target_type text,
  target_id uuid,
  note text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_actor_id_idx on public.audit_log (actor_id);
create index audit_log_action_idx on public.audit_log (action);
create index audit_log_target_idx on public.audit_log (target_type, target_id);

create or replace function public.write_audit_log(
  p_action text,
  p_target_type text default null,
  p_target_id uuid default null,
  p_note text default null,
  p_meta jsonb default '{}'::jsonb
)
returns public.audit_log
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_label text;
  v_row public.audit_log%rowtype;
begin
  if v_uid is not null then
    select coalesce(p.display_name, p.first_name, p.email, v_uid::text)
    into v_label
    from public.profiles p
    where p.id = v_uid;
  end if;

  insert into public.audit_log (
    actor_id, actor_label, action, target_type, target_id, note, meta
  )
  values (
    v_uid, v_label, p_action, p_target_type, p_target_id, p_note,
    coalesce(p_meta, '{}'::jsonb)
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- Internal only — called from admin RPCs (not clients)
revoke all on function public.write_audit_log(text, text, uuid, text, jsonb)
  from public, anon, authenticated;

-- Prevent UPDATE/DELETE on audit_log for non-service roles
create or replace function public.audit_log_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;

create trigger audit_log_immutable
  before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

-- =============================================================================
-- Public RPCs: reviews, refunds, payouts, chat
-- =============================================================================

create or replace function public.create_review(
  p_target_type public.review_target_type,
  p_target_id uuid,
  p_rating int,
  p_body text default null,
  p_tags text[] default '{}',
  p_photo_urls text[] default '{}',
  p_anonymous boolean default false,
  p_order_id uuid default null
)
returns public.reviews
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reviews%rowtype;
  v_order public.orders%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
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

grant execute on function public.create_review(
  public.review_target_type, uuid, int, text, text[], text[], boolean, uuid
) to authenticated;

-- ---- Refunds ----

create or replace function public.request_refund(
  p_order_id uuid,
  p_amount int,
  p_reason text default null,
  p_issue_id uuid default null,
  p_destination public.refund_destination default 'wallet'
)
returns public.refunds
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_completed int;
  v_row public.refunds%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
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

grant execute on function public.request_refund(
  uuid, int, text, uuid, public.refund_destination
) to authenticated;

create or replace function public.process_refund(
  p_refund_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns public.refunds
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_refund public.refunds%rowtype;
  v_order public.orders%rowtype;
  v_tx public.wallet_transactions%rowtype;
  v_completed int;
  v_next_status public.refund_status;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  select * into v_refund
  from public.refunds r
  where r.id = p_refund_id
    and r.deleted_at is null
  for update;

  if not found then
    raise exception 'refund not found' using errcode = 'P0001';
  end if;

  if v_refund.status <> 'requested' then
    raise exception 'refund is not requested' using errcode = 'P0001';
  end if;

  select * into v_order
  from public.orders o
  where o.id = v_refund.order_id
  for update;

  if not p_approve then
    if nullif(trim(coalesce(p_reason, '')), '') is null then
      raise exception 'reject reason required' using errcode = 'P0001';
    end if;

    update public.refunds
    set status = 'rejected',
        reject_reason = trim(p_reason),
        processed_by = v_uid,
        processed_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where id = v_refund.id
    returning * into v_refund;

    perform public.write_audit_log(
      'refund.reject', 'refund', v_refund.id, p_reason, '{}'::jsonb
    );
    return v_refund;
  end if;

  select coalesce(sum(r.amount), 0) into v_completed
  from public.refunds r
  where r.order_id = v_refund.order_id
    and r.deleted_at is null
    and r.status in ('approved', 'completed')
    and r.id <> v_refund.id;

  if v_completed + v_refund.amount > v_order.total_amount then
    raise exception 'refund exceeds order total' using errcode = 'P0001';
  end if;

  if v_refund.destination = 'wallet' then
    v_tx := public.apply_wallet_delta(
      v_order.customer_id,
      v_refund.amount,
      'refund',
      'Order refund',
      'استرداد طلب',
      'refund',
      v_refund.id
    );
    v_next_status := 'completed';
  else
    -- original/manual: approved pending gateway/manual payout
    v_next_status := 'approved';
  end if;

  update public.refunds
  set status = v_next_status,
      processed_by = v_uid,
      processed_at = timezone('utc', now()),
      wallet_tx_id = v_tx.id,
      updated_at = timezone('utc', now())
  where id = v_refund.id
  returning * into v_refund;

  if v_next_status = 'completed' and v_refund.order_issue_id is not null then
    update public.order_issues
    set status = 'refunded',
        resolved_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    where id = v_refund.order_issue_id;
  end if;

  perform public.write_audit_log(
    'refund.process',
    'refund',
    v_refund.id,
    null,
    jsonb_build_object('status', v_next_status, 'destination', v_refund.destination)
  );

  return v_refund;
end;
$$;

grant execute on function public.process_refund(uuid, boolean, text) to authenticated;

-- ---- Payouts ----

create or replace function public.store_commission_percent(p_store_id uuid)
returns numeric
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_override numeric;
  v_type public.store_type;
  v_default numeric;
  v_fees jsonb;
begin
  select commission_percent into v_override
  from public.store_commission_overrides
  where store_id = p_store_id;

  if v_override is not null then
    return v_override;
  end if;

  select store_type into v_type from public.stores where id = p_store_id;

  select commission_by_type into v_fees
  from public.platform_fee_settings
  order by updated_at desc
  limit 1;

  v_default := coalesce((v_fees ->> v_type::text)::numeric, 12);
  return v_default;
end;
$$;

create or replace function public.request_payout(
  p_store_id uuid,
  p_period_start date,
  p_period_end date
)
returns public.payouts
language plpgsql
security definer
set search_path = public, extensions
as $$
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

grant execute on function public.request_payout(uuid, date, date) to authenticated;

create or replace function public.decide_payout(
  p_payout_id uuid,
  p_status public.payout_status,
  p_reference text default null,
  p_reason text default null
)
returns public.payouts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.payouts%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_status not in ('approved', 'on_hold', 'paid', 'rejected', 'vendor_owes') then
    raise exception 'invalid payout decision status' using errcode = 'P0001';
  end if;

  select * into v_row
  from public.payouts p
  where p.id = p_payout_id
    and p.deleted_at is null
  for update;

  if not found then
    raise exception 'payout not found' using errcode = 'P0001';
  end if;

  if p_status = 'rejected' and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reject/hold reason required' using errcode = 'P0001';
  end if;

  if p_status = 'on_hold' and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'hold reason required' using errcode = 'P0001';
  end if;

  if p_status = 'paid' and nullif(trim(coalesce(p_reference, '')), '') is null then
    raise exception 'payment reference required' using errcode = 'P0001';
  end if;

  update public.payouts
  set status = p_status,
      reference = coalesce(p_reference, reference),
      hold_reason = case
        when p_status in ('on_hold', 'rejected') then trim(p_reason)
        else hold_reason
      end,
      reviewed_by = v_uid,
      paid_at = case
        when p_status = 'paid' then timezone('utc', now())
        else paid_at
      end,
      updated_at = timezone('utc', now())
  where id = p_payout_id
  returning * into v_row;

  -- Release orders so they can enter a future payout
  if p_status = 'rejected' then
    delete from public.payout_orders where payout_id = p_payout_id;
  end if;

  perform public.write_audit_log(
    'payout.decide',
    'payout',
    p_payout_id,
    p_reason,
    jsonb_build_object('status', p_status, 'reference', p_reference)
  );

  return v_row;
end;
$$;

grant execute on function public.decide_payout(
  uuid, public.payout_status, text, text
) to authenticated;

-- ---- Chat ----

create or replace function public.start_conversation(
  p_listing_id uuid default null,
  p_store_id uuid default null,
  p_provider_id uuid default null,
  p_profile_id uuid default null
)
returns public.conversations
language plpgsql
security definer
set search_path = public, extensions
as $$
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

grant execute on function public.start_conversation(uuid, uuid, uuid, uuid)
  to authenticated;

create or replace function public.send_message(
  p_conversation_id uuid,
  p_message_type public.message_type default 'text',
  p_body text default null,
  p_photo_url text default null,
  p_payload jsonb default '{}'::jsonb
)
returns public.messages
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.messages%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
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

grant execute on function public.send_message(
  uuid, public.message_type, text, text, jsonb
) to authenticated;

-- =============================================================================
-- INTERNAL-ONLY: revoke client EXECUTE on helpers / triggers
-- =============================================================================

revoke all on function public.apply_wallet_delta(
  uuid, int, public.wallet_tx_type, text, text, text, uuid
) from public, anon, authenticated;

revoke all on function public.ensure_wallet(uuid) from public, anon, authenticated;

revoke all on function public.recompute_target_rating(
  public.review_target_type, uuid
) from public, anon, authenticated;

revoke all on function public.restore_order_stock(uuid)
  from public, anon, authenticated;

revoke all on function public.compute_product_unit_price(int, jsonb, jsonb)
  from public, anon, authenticated;

revoke all on function public.promo_line_eligible(
  public.promo_applies_to, uuid, uuid, uuid[], uuid[]
) from public, anon, authenticated;

revoke all on function public.compute_public_location(geography, double precision)
  from public, anon, authenticated;

revoke all on function public.store_commission_percent(uuid)
  from public, anon, authenticated;

revoke all on function public.allow_rating_update() from public, anon, authenticated;

-- Trigger functions (defense in depth)
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.after_message_insert() from public, anon, authenticated;
revoke all on function public.reviews_refresh_ratings() from public, anon, authenticated;
revoke all on function public.protect_review_columns() from public, anon, authenticated;
revoke all on function public.protect_refunds_insert() from public, anon, authenticated;
revoke all on function public.protect_payout_amount_columns() from public, anon, authenticated;
revoke all on function public.protect_profile_privileged_columns() from public, anon, authenticated;
revoke all on function public.profiles_ensure_wallet() from public, anon, authenticated;
revoke all on function public.audit_log_immutable() from public, anon, authenticated;
revoke all on function public.log_order_status_change() from public, anon, authenticated;
revoke all on function public.set_geo_privacy_public_location() from public, anon, authenticated;
revoke all on function public.set_listing_public_location() from public, anon, authenticated;
