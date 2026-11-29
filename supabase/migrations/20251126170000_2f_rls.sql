-- =============================================================================
-- Phase 2f — RLS, column privileges, function EXECUTE lockdown
--
-- 1) Default privileges: new functions not PUBLIC-executable
-- 2) REVOKE EXECUTE on all public functions from PUBLIC/anon; grant intended RPCs
-- 3) Column-level: explicit SELECT/INSERT/UPDATE (never table-level SELECT +
--    column REVOKE — that does nothing for the revoked columns)
-- 4) Helpers / insert guards / decide_verification ownership linking
-- 5) ENABLE ROW LEVEL SECURITY + policies for every public table
-- Seed: 2g.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Default privileges (future functions)
-- -----------------------------------------------------------------------------

alter default privileges in schema public
  revoke execute on functions from public;

alter default privileges in schema public
  revoke execute on functions from anon;

alter default privileges for role postgres in schema public
  revoke execute on functions from public;

alter default privileges for role postgres in schema public
  revoke execute on functions from anon;

-- -----------------------------------------------------------------------------
-- 1. Helpers needed by RLS / RPCs (before EXECUTE grants)
-- -----------------------------------------------------------------------------

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.profile_id = auth.uid()
      and cp.deleted_at is null
  );
$$;

comment on function public.is_conversation_participant(uuid) is
  'SECURITY DEFINER: auth.uid() is an active participant (avoids RLS recursion).';

-- Exact phone when contact_via_petze = false (or poster/staff)
create or replace function public.get_lost_found_phone(p_post_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_poster uuid;
  v_via_petze boolean;
  v_phone text;
  v_deleted timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select p.poster_id, p.contact_via_petze, p.phone, p.deleted_at
  into v_poster, v_via_petze, v_phone, v_deleted
  from public.lost_found_posts p
  where p.id = p_post_id;

  if not found or v_deleted is not null then
    raise exception 'lost & found post not found' using errcode = 'P0001';
  end if;

  if not (
    public.is_staff()
    or v_poster = v_uid
    or v_via_petze is false
  ) then
    raise exception 'not allowed to read lost & found phone'
      using errcode = '42501';
  end if;

  return v_phone;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1b. Function EXECUTE lockdown
-- -----------------------------------------------------------------------------

revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;

grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;

grant execute on function public.place_order(
  uuid, public.order_fulfillment, public.order_payment_method, text, uuid, text, timestamptz
) to authenticated;

grant execute on function public.transition_order_status(
  uuid, public.order_status, text
) to authenticated;

grant execute on function public.attach_prescription(uuid, uuid) to authenticated;

grant execute on function public.get_listing_location(uuid) to authenticated;
grant execute on function public.get_stray_report_location(uuid) to authenticated;
grant execute on function public.get_lost_found_location(uuid) to authenticated;
grant execute on function public.get_lost_found_sighting_location(uuid) to authenticated;
grant execute on function public.get_lost_found_phone(uuid) to authenticated;

grant execute on function public.nearest_emergency_vets(
  double precision, double precision, double precision, int
) to authenticated, anon;

grant execute on function public.nearest_sos_partners(
  double precision, double precision, public.stray_animal_type, double precision, int
) to authenticated, anon;

grant execute on function public.transition_stray_report(
  uuid, public.stray_report_status, uuid
) to authenticated;

grant execute on function public.decide_adoption_application(
  uuid, public.adoption_application_status, text
) to authenticated;

grant execute on function public.increment_lost_found_share(uuid)
  to authenticated, anon;

grant execute on function public.increment_listing_view(uuid)
  to authenticated, anon;

grant execute on function public.decide_verification(
  uuid, public.verification_status, text
) to authenticated;

grant execute on function public.create_review(
  public.review_target_type, uuid, int, text, text[], text[], boolean, uuid
) to authenticated;

grant execute on function public.request_refund(
  uuid, int, text, uuid, public.refund_destination
) to authenticated;

grant execute on function public.process_refund(uuid, boolean, text)
  to authenticated;

grant execute on function public.request_payout(uuid, date, date)
  to authenticated;

grant execute on function public.decide_payout(
  uuid, public.payout_status, text, text
) to authenticated;

grant execute on function public.start_conversation(uuid, uuid, uuid, uuid)
  to authenticated;

grant execute on function public.send_message(
  uuid, public.message_type, text, text, jsonb
) to authenticated;

-- Admin write RPCs granted after they are created below (section 4b)

grant execute on function public.is_admin() to authenticated, anon;
grant execute on function public.is_staff() to authenticated, anon;
grant execute on function public.is_service_role() to authenticated, anon;
grant execute on function public.is_store_member(uuid, public.store_member_role[])
  to authenticated, anon;
grant execute on function public.is_provider_member(uuid, public.provider_member_role[])
  to authenticated, anon;
grant execute on function public.is_sos_partner_member(uuid, public.sos_partner_member_role[])
  to authenticated, anon;
grant execute on function public.is_conversation_participant(uuid)
  to authenticated, anon;

-- -----------------------------------------------------------------------------
-- 2. Column-level privileges — private locations & PII
--    MUST use GRANT SELECT (col list), never table-level SELECT + REVOKE col.
-- -----------------------------------------------------------------------------

-- listings: exclude location, location_salt, microchip_number
revoke all on table public.listings from public, anon, authenticated;

grant select (
  id, slug, seller_profile_id, seller_kind, kennel_id, litter_id, dam_id, sire_id,
  pet_id, listing_type, status, title_en, title_ar, description_en, description_ar,
  species, breed_id, breed_other, gender, age_months, price_amount, currency, city_id,
  public_location, is_vaccinated, has_microchip, vet_checked, health_guarantee,
  health_guarantee_days, traits, adoption_requirements, looking_for, views_count,
  moderated_by, moderated_at, rejection_reason, published_at, created_at, updated_at,
  deleted_at
) on table public.listings to anon, authenticated;

grant insert (
  id, slug, seller_profile_id, seller_kind, kennel_id, litter_id, dam_id, sire_id,
  pet_id, listing_type, status, title_en, title_ar, description_en, description_ar,
  species, breed_id, breed_other, gender, age_months, price_amount, currency, city_id,
  location, public_location, is_vaccinated, has_microchip, microchip_number,
  vet_checked, health_guarantee, health_guarantee_days, traits, adoption_requirements,
  looking_for, published_at
) on table public.listings to authenticated;

grant update (
  slug, seller_kind, kennel_id, litter_id, dam_id, sire_id, pet_id, listing_type,
  status, title_en, title_ar, description_en, description_ar, species, breed_id,
  breed_other, gender, age_months, price_amount, currency, city_id, location,
  public_location, is_vaccinated, has_microchip, microchip_number, vet_checked,
  health_guarantee, health_guarantee_days, traits, adoption_requirements, looking_for,
  moderated_by, moderated_at, rejection_reason, published_at, deleted_at
) on table public.listings to authenticated;

grant delete on table public.listings to authenticated;

grant select on table public.listings_public_v to anon, authenticated;

-- stray_reports: exclude location, location_salt
revoke all on table public.stray_reports from public, anon, authenticated;

grant select (
  id, reporter_id, animal_type, conditions, consciousness, note, address_line,
  landmark, photo_urls, status, partner_id, assigned_at, picked_up_at, closed_at,
  public_location, created_at, updated_at, deleted_at
) on table public.stray_reports to anon, authenticated;

grant insert (
  id, reporter_id, animal_type, conditions, consciousness, note, address_line,
  landmark, photo_urls, status, location, public_location
) on table public.stray_reports to authenticated;

grant update (
  animal_type, conditions, consciousness, note, address_line, landmark, photo_urls,
  status, partner_id, assigned_at, picked_up_at, closed_at, location, public_location,
  deleted_at
) on table public.stray_reports to authenticated;

grant select on table public.stray_reports_public_v to anon, authenticated;

-- lost_found_posts: exclude location, location_salt, phone
revoke all on table public.lost_found_posts from public, anon, authenticated;

grant select (
  id, poster_id, pet_id, mode, status, name, species, breed_id, breed_other, color,
  gender, size_label, age_range, collar, has_microchip, photo_url, photo_urls,
  area_label, description_en, description_ar, reward_amount, currency,
  contact_via_petze, share_count, public_location, reunited_at, created_at,
  updated_at, deleted_at
) on table public.lost_found_posts to anon, authenticated;

grant insert (
  id, poster_id, pet_id, mode, status, name, species, breed_id, breed_other, color,
  gender, size_label, age_range, collar, has_microchip, photo_url, photo_urls,
  area_label, description_en, description_ar, reward_amount, currency,
  contact_via_petze, phone, location, public_location, reunited_at
) on table public.lost_found_posts to authenticated;

grant update (
  pet_id, mode, status, name, species, breed_id, breed_other, color, gender,
  size_label, age_range, collar, has_microchip, photo_url, photo_urls, area_label,
  description_en, description_ar, reward_amount, currency, contact_via_petze, phone,
  location, public_location, reunited_at, deleted_at
) on table public.lost_found_posts to authenticated;

grant delete on table public.lost_found_posts to authenticated;

grant select on table public.lost_found_posts_public_v to anon, authenticated;

-- lost_found_sightings: exclude location, location_salt
revoke all on table public.lost_found_sightings from public, anon, authenticated;

grant select (
  id, post_id, reporter_id, area_label, note, photo_url, public_location, seen_at,
  created_at, updated_at, deleted_at
) on table public.lost_found_sightings to anon, authenticated;

grant insert (
  id, post_id, reporter_id, area_label, note, photo_url, location, public_location,
  seen_at
) on table public.lost_found_sightings to authenticated;

grant update (
  area_label, note, photo_url, location, public_location, seen_at, deleted_at
) on table public.lost_found_sightings to authenticated;

grant select on table public.lost_found_sightings_public_v to anon, authenticated;

grant select on table public.pharmacists_with_license_status to authenticated;
grant select on table public.pharmacy_batches_with_expiry to authenticated;

-- -----------------------------------------------------------------------------
-- 2b. profiles_public_v (security definer / security_invoker = false)
-- -----------------------------------------------------------------------------

create or replace view public.profiles_public_v
with (security_invoker = false)
as
select
  p.id,
  p.display_name,
  p.first_name,
  p.avatar_url,
  p.is_verified,
  p.role,
  p.city_id
from public.profiles p
where p.deleted_at is null;

comment on view public.profiles_public_v is
  'Public profile cards only; base profiles SELECT is own/staff.';

grant select on table public.profiles_public_v to authenticated, anon;

-- -----------------------------------------------------------------------------
-- 3. Baseline table grants (RLS still filters rows)
-- -----------------------------------------------------------------------------

do $$
declare
  t text;
  tables text[] := array[
    'countries','cities','profiles','addresses','breeds','pets',
    'pet_allergies','pet_conditions','pet_vaccinations','pet_weights',
    'pet_medical_history','pet_documents',
    'kennels','kennel_breeds','kennel_parents','litters',
    'listing_images','listing_documents','favorites',
    'stores','store_members','product_categories','products',
    'promotions','promotion_redemptions','carts','cart_items',
    'orders','order_items','order_status_history','delivery_tracking','order_issues',
    'pharmacists','pharmacy_batches','prescriptions',
    'service_providers','provider_members','provider_service_groups',
    'provider_services','provider_working_hours',
    'adoption_pets','adoption_applications',
    'sos_partners','sos_partner_members',
    'places',
    'conversations','conversation_participants','messages',
    'reviews','verification_applications','verification_documents',
    'reports','moderation_actions',
    'wallets','wallet_transactions',
    'platform_fee_settings','store_commission_overrides',
    'payouts','payout_orders','refunds',
    'notifications','broadcasts','cms_banners','audit_log'
  ];
begin
  foreach t in array tables loop
    execute format('revoke all on table public.%I from public', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format(
      'grant insert, update, delete on table public.%I to authenticated', t
    );
  end loop;
end;
$$;

grant select on table public.countries to anon;
grant select on table public.cities to anon;
grant select on table public.breeds to anon;
grant select on table public.cms_banners to anon;
grant select on table public.places to anon;
grant select on table public.stores to anon;
grant select on table public.products to anon;
grant select on table public.product_categories to anon;
grant select on table public.service_providers to anon;
grant select on table public.provider_services to anon;
grant select on table public.provider_service_groups to anon;
grant select on table public.provider_working_hours to anon;
grant select on table public.kennels to anon;
grant select on table public.reviews to anon;
grant select on table public.sos_partners to anon;

-- RPC-only mutation tables
revoke insert, update, delete on table public.audit_log from authenticated;
revoke insert, update, delete on table public.orders from authenticated;
revoke insert, update, delete on table public.order_items from authenticated;
revoke insert, update, delete on table public.order_status_history from authenticated;
revoke insert, update, delete on table public.refunds from authenticated;
revoke insert, update, delete on table public.payouts from authenticated;
revoke insert, update, delete on table public.payout_orders from authenticated;
revoke insert, update, delete on table public.wallet_transactions from authenticated;
revoke insert, update, delete on table public.wallets from authenticated;
revoke insert, update, delete on table public.promotion_redemptions from authenticated;
revoke insert, update, delete on table public.moderation_actions from authenticated;
revoke insert, update, delete on table public.broadcasts from authenticated;
revoke insert, update on table public.platform_fee_settings from authenticated;
revoke insert, update, delete on table public.store_commission_overrides from authenticated;
grant select on table public.platform_fee_settings to authenticated;

-- Chat: only start_conversation / send_message create rows
revoke insert, delete on table public.conversations from authenticated;
revoke insert, delete on table public.conversation_participants from authenticated;
revoke insert, update, delete on table public.messages from authenticated;
revoke update on table public.conversation_participants from authenticated;
grant update (
  is_muted, is_archived, is_blocked, last_read_at, unread_count
) on table public.conversation_participants to authenticated;

-- Profiles: no delete by clients; no insert (trigger on auth.users)
revoke insert, delete on table public.profiles from authenticated;

-- -----------------------------------------------------------------------------
-- 4. Insert / write guards (triggers)
-- -----------------------------------------------------------------------------

-- Verifications: non-staff insert pending + null links; update only while pending
create or replace function public.protect_verification_application_client()
returns trigger
language plpgsql
as $$
declare
  v_allow text;
begin
  if public.is_service_role() then
    return new;
  end if;

  begin
    v_allow := current_setting('petze.allow_verification_link', true);
  exception
    when others then
      v_allow := null;
  end;

  if public.is_staff() and v_allow is distinct from 'on' then
    -- Staff may edit application fields, but entity linking only via decide_verification
    if tg_op = 'UPDATE'
       and (
         new.store_id is distinct from old.store_id
         or new.provider_id is distinct from old.provider_id
         or new.kennel_id is distinct from old.kennel_id
         or new.pharmacist_id is distinct from old.pharmacist_id
         or new.sos_partner_id is distinct from old.sos_partner_id
       ) then
      raise exception 'link entities only via decide_verification()'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if v_allow = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.store_id := null;
    new.provider_id := null;
    new.kennel_id := null;
    new.pharmacist_id := null;
    new.sos_partner_id := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.reject_reason := null;
    return new;
  end if;

  -- UPDATE (non-staff)
  if old.status is distinct from 'pending' then
    raise exception 'verification applications can only be edited while pending'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    raise exception 'verification status can only be changed via decide_verification()'
      using errcode = '42501';
  end if;

  new.store_id := old.store_id;
  new.provider_id := old.provider_id;
  new.kennel_id := old.kennel_id;
  new.pharmacist_id := old.pharmacist_id;
  new.sos_partner_id := old.sos_partner_id;
  new.reviewed_by := old.reviewed_by;
  new.reviewed_at := old.reviewed_at;
  new.reject_reason := old.reject_reason;
  new.applicant_id := old.applicant_id;

  return new;
end;
$$;

drop trigger if exists verification_applications_protect_client
  on public.verification_applications;
create trigger verification_applications_protect_client
  before insert or update on public.verification_applications
  for each row execute function public.protect_verification_application_client();

-- decide_verification: link entities from payload; verify applicant ownership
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
  v_store_id uuid;
  v_provider_id uuid;
  v_kennel_id uuid;
  v_pharmacist_id uuid;
  v_sos_partner_id uuid;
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

  -- Entity ids live in payload until linked here
  begin
    v_store_id := nullif(v_app.payload->>'store_id', '')::uuid;
  exception when others then
    raise exception 'invalid payload.store_id' using errcode = 'P0001';
  end;
  begin
    v_provider_id := nullif(v_app.payload->>'provider_id', '')::uuid;
  exception when others then
    raise exception 'invalid payload.provider_id' using errcode = 'P0001';
  end;
  begin
    v_kennel_id := nullif(v_app.payload->>'kennel_id', '')::uuid;
  exception when others then
    raise exception 'invalid payload.kennel_id' using errcode = 'P0001';
  end;
  begin
    v_pharmacist_id := nullif(v_app.payload->>'pharmacist_id', '')::uuid;
  exception when others then
    raise exception 'invalid payload.pharmacist_id' using errcode = 'P0001';
  end;
  begin
    v_sos_partner_id := nullif(v_app.payload->>'sos_partner_id', '')::uuid;
  exception when others then
    raise exception 'invalid payload.sos_partner_id' using errcode = 'P0001';
  end;

  if p_status = 'approved' then
    if v_store_id is not null
       and not exists (
         select 1 from public.stores s
         where s.id = v_store_id
           and s.owner_id = v_app.applicant_id
           and s.deleted_at is null
       ) then
      raise exception 'store not owned by applicant' using errcode = 'P0001';
    end if;

    if v_provider_id is not null
       and not exists (
         select 1 from public.service_providers sp
         where sp.id = v_provider_id
           and sp.owner_id = v_app.applicant_id
           and sp.deleted_at is null
       ) then
      raise exception 'provider not owned by applicant' using errcode = 'P0001';
    end if;

    if v_kennel_id is not null
       and not exists (
         select 1 from public.kennels k
         where k.id = v_kennel_id
           and k.owner_id = v_app.applicant_id
           and k.deleted_at is null
       ) then
      raise exception 'kennel not owned by applicant' using errcode = 'P0001';
    end if;

    if v_pharmacist_id is not null
       and not exists (
         select 1
         from public.pharmacists ph
         join public.stores s on s.id = ph.store_id
         where ph.id = v_pharmacist_id
           and ph.deleted_at is null
           and (
             ph.profile_id = v_app.applicant_id
             or s.owner_id = v_app.applicant_id
           )
       ) then
      raise exception 'pharmacist not owned by applicant' using errcode = 'P0001';
    end if;

    if v_sos_partner_id is not null
       and not exists (
         select 1 from public.sos_partners sp
         where sp.id = v_sos_partner_id
           and sp.owner_id = v_app.applicant_id
           and sp.deleted_at is null
       ) then
      raise exception 'sos partner not owned by applicant' using errcode = 'P0001';
    end if;
  else
    v_store_id := null;
    v_provider_id := null;
    v_kennel_id := null;
    v_pharmacist_id := null;
    v_sos_partner_id := null;
  end if;

  perform set_config('petze.allow_verification_link', 'on', true);

  update public.verification_applications
  set status = p_status,
      store_id = case when p_status = 'approved' then v_store_id else null end,
      provider_id = case when p_status = 'approved' then v_provider_id else null end,
      kennel_id = case when p_status = 'approved' then v_kennel_id else null end,
      pharmacist_id = case when p_status = 'approved' then v_pharmacist_id else null end,
      sos_partner_id = case when p_status = 'approved' then v_sos_partner_id else null end,
      reject_reason = case when p_status = 'rejected' then trim(p_reason) else null end,
      reviewed_by = v_uid,
      reviewed_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  where id = v_app.id
  returning * into v_app;

  if p_status = 'approved' then
    v_role := case v_app.kind
      when 'vendor' then 'vendor'::public.app_role
      when 'provider' then 'service_provider'::public.app_role
      when 'kennel' then 'vendor'::public.app_role
      else null
    end;

    if v_role is not null then
      perform public.admin_set_role(v_app.applicant_id, v_role);
    end if;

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

-- Prescriptions: non-staff insert → pending; status/review only pharmacists
create or replace function public.protect_prescription_client_write()
returns trigger
language plpgsql
as $$
declare
  v_can_review boolean;
begin
  if public.is_service_role() or public.is_staff() then
    return new;
  end if;

  v_can_review := public.is_store_member(
    new.store_id,
    array['pharmacist', 'owner', 'manager']::public.store_member_role[]
  );

  if tg_op = 'INSERT' then
    if not v_can_review then
      new.status := 'pending';
      new.reviewed_by_pharmacist_id := null;
      new.reviewed_at := null;
      new.reject_reason := null;
      new.request_info := null;
      new.review_log := '[]'::jsonb;
    end if;
    return new;
  end if;

  -- UPDATE
  if not v_can_review then
    if new.status is distinct from old.status
       or new.reviewed_by_pharmacist_id is distinct from old.reviewed_by_pharmacist_id
       or new.reviewed_at is distinct from old.reviewed_at
       or new.reject_reason is distinct from old.reject_reason
       or new.request_info is distinct from old.request_info
       or new.checklist is distinct from old.checklist
       or new.review_log is distinct from old.review_log then
      raise exception 'prescription review fields require pharmacist/owner/manager'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists prescriptions_protect_client_write on public.prescriptions;
create trigger prescriptions_protect_client_write
  before insert or update on public.prescriptions
  for each row execute function public.protect_prescription_client_write();

-- Adoption applications: insert → status new
create or replace function public.protect_adoption_application_insert()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() or public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'new';
    new.reject_reason := null;
  end if;

  return new;
end;
$$;

drop trigger if exists adoption_applications_protect_insert
  on public.adoption_applications;
create trigger adoption_applications_protect_insert
  before insert on public.adoption_applications
  for each row execute function public.protect_adoption_application_insert();

-- Stray reports: insert → new, unassigned
create or replace function public.protect_stray_report_insert()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() or public.is_staff() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'new';
    new.partner_id := null;
    new.assigned_at := null;
    new.picked_up_at := null;
    new.closed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists stray_reports_protect_insert on public.stray_reports;
create trigger stray_reports_protect_insert
  before insert on public.stray_reports
  for each row execute function public.protect_stray_report_insert();

-- Order issues: order must belong to caller; store_id from order
create or replace function public.protect_order_issue_insert()
returns trigger
language plpgsql
as $$
declare
  v_order public.orders%rowtype;
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select * into v_order
    from public.orders o
    where o.id = new.order_id
      and o.deleted_at is null;

    if not found then
      raise exception 'order not found' using errcode = 'P0001';
    end if;

    if not public.is_staff() and v_order.customer_id is distinct from auth.uid() then
      raise exception 'order does not belong to caller' using errcode = '42501';
    end if;

    new.store_id := v_order.store_id;
    if not public.is_staff() then
      new.customer_id := auth.uid();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists order_issues_protect_insert on public.order_issues;
create trigger order_issues_protect_insert
  before insert on public.order_issues
  for each row execute function public.protect_order_issue_insert();

-- -----------------------------------------------------------------------------
-- 4b. Staff / admin write RPCs (audit-logged)
-- -----------------------------------------------------------------------------

create or replace function public.upsert_broadcast(
  p_id uuid default null,
  p_title_en text default null,
  p_title_ar text default null,
  p_message_en text default null,
  p_message_ar text default null,
  p_audience text default null,
  p_audience_label text default null,
  p_audience_size int default null,
  p_link_path text default null,
  p_scheduled_for timestamptz default null
)
returns public.broadcasts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.broadcasts%rowtype;
  v_status public.broadcast_status;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_id is null then
    if nullif(trim(coalesce(p_title_en, '')), '') is null
       or nullif(trim(coalesce(p_message_en, '')), '') is null
       or nullif(trim(coalesce(p_audience, '')), '') is null then
      raise exception 'title_en, message_en, and audience are required'
        using errcode = 'P0001';
    end if;

    v_status := case
      when p_scheduled_for is not null then 'scheduled'::public.broadcast_status
      else 'draft'::public.broadcast_status
    end;

    insert into public.broadcasts (
      title_en, title_ar, message_en, message_ar,
      audience, audience_label, audience_size, link_path,
      status, scheduled_for, created_by
    )
    values (
      trim(p_title_en), nullif(trim(coalesce(p_title_ar, '')), ''),
      trim(p_message_en), nullif(trim(coalesce(p_message_ar, '')), ''),
      trim(p_audience), nullif(trim(coalesce(p_audience_label, '')), ''),
      p_audience_size, nullif(trim(coalesce(p_link_path, '')), ''),
      v_status, p_scheduled_for, v_uid
    )
    returning * into v_row;
  else
    select * into v_row
    from public.broadcasts b
    where b.id = p_id and b.deleted_at is null
    for update;

    if not found then
      raise exception 'broadcast not found' using errcode = 'P0001';
    end if;

    if v_row.status in ('sent', 'cancelled') then
      raise exception 'cannot edit a % broadcast', v_row.status
        using errcode = 'P0001';
    end if;

    update public.broadcasts
    set title_en = coalesce(nullif(trim(coalesce(p_title_en, '')), ''), title_en),
        title_ar = case
          when p_title_ar is null then title_ar
          else nullif(trim(p_title_ar), '')
        end,
        message_en = coalesce(nullif(trim(coalesce(p_message_en, '')), ''), message_en),
        message_ar = case
          when p_message_ar is null then message_ar
          else nullif(trim(p_message_ar), '')
        end,
        audience = coalesce(nullif(trim(coalesce(p_audience, '')), ''), audience),
        audience_label = case
          when p_audience_label is null then audience_label
          else nullif(trim(p_audience_label), '')
        end,
        audience_size = coalesce(p_audience_size, audience_size),
        link_path = case
          when p_link_path is null then link_path
          else nullif(trim(p_link_path), '')
        end,
        scheduled_for = coalesce(p_scheduled_for, scheduled_for),
        status = case
          when coalesce(p_scheduled_for, scheduled_for) is not null
            then 'scheduled'::public.broadcast_status
          else 'draft'::public.broadcast_status
        end,
        updated_at = timezone('utc', now())
    where id = p_id
    returning * into v_row;
  end if;

  perform public.write_audit_log(
    case when p_id is null then 'broadcast.create' else 'broadcast.update' end,
    'broadcast',
    v_row.id,
    null,
    jsonb_build_object('status', v_row.status, 'audience', v_row.audience)
  );

  return v_row;
end;
$$;

create or replace function public.send_broadcast(p_id uuid)
returns public.broadcasts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.broadcasts%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  select * into v_row
  from public.broadcasts b
  where b.id = p_id and b.deleted_at is null
  for update;

  if not found then
    raise exception 'broadcast not found' using errcode = 'P0001';
  end if;

  if v_row.status not in ('draft', 'scheduled') then
    raise exception 'broadcast cannot be sent from status %', v_row.status
      using errcode = 'P0001';
  end if;

  update public.broadcasts
  set status = 'sent',
      sent_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  where id = p_id
  returning * into v_row;

  perform public.write_audit_log(
    'broadcast.send', 'broadcast', v_row.id, null,
    jsonb_build_object('audience', v_row.audience)
  );

  return v_row;
end;
$$;

create or replace function public.cancel_broadcast(p_id uuid)
returns public.broadcasts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.broadcasts%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  select * into v_row
  from public.broadcasts b
  where b.id = p_id and b.deleted_at is null
  for update;

  if not found then
    raise exception 'broadcast not found' using errcode = 'P0001';
  end if;

  if v_row.status = 'sent' then
    raise exception 'cannot cancel a sent broadcast' using errcode = 'P0001';
  end if;

  if v_row.status = 'cancelled' then
    return v_row;
  end if;

  update public.broadcasts
  set status = 'cancelled',
      updated_at = timezone('utc', now())
  where id = p_id
  returning * into v_row;

  perform public.write_audit_log(
    'broadcast.cancel', 'broadcast', v_row.id, null,
    jsonb_build_object('was_status', 'draft')
  );

  return v_row;
end;
$$;

create or replace function public.update_platform_fees(
  p_service_fee int,
  p_delivery_fee_default int,
  p_commission_by_type jsonb
)
returns public.platform_fee_settings
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.platform_fee_settings%rowtype;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  if p_service_fee is null or p_service_fee < 0
     or p_delivery_fee_default is null or p_delivery_fee_default < 0 then
    raise exception 'fees must be non-negative' using errcode = 'P0001';
  end if;

  if p_commission_by_type is null or jsonb_typeof(p_commission_by_type) <> 'object' then
    raise exception 'commission_by_type must be a json object' using errcode = 'P0001';
  end if;

  select * into v_row
  from public.platform_fee_settings
  order by created_at asc
  limit 1
  for update;

  if not found then
    insert into public.platform_fee_settings (
      service_fee_amount, delivery_fee_default_amount,
      commission_by_type, updated_by
    )
    values (
      p_service_fee, p_delivery_fee_default,
      p_commission_by_type, v_uid
    )
    returning * into v_row;
  else
    update public.platform_fee_settings
    set service_fee_amount = p_service_fee,
        delivery_fee_default_amount = p_delivery_fee_default,
        commission_by_type = p_commission_by_type,
        updated_by = v_uid,
        updated_at = timezone('utc', now())
    where id = v_row.id
    returning * into v_row;
  end if;

  perform public.write_audit_log(
    'platform_fees.update', 'platform_fee_settings', v_row.id, null,
    jsonb_build_object(
      'service_fee', p_service_fee,
      'delivery_fee_default', p_delivery_fee_default,
      'commission_by_type', p_commission_by_type
    )
  );

  return v_row;
end;
$$;

create or replace function public.set_store_commission(
  p_store_id uuid,
  p_percent numeric,
  p_note text default null
)
returns public.store_commission_overrides
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.store_commission_overrides%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_store_id is null then
    raise exception 'store_id required' using errcode = 'P0001';
  end if;

  if p_percent is null or p_percent < 0 or p_percent > 100 then
    raise exception 'commission percent must be 0–100' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.stores s
    where s.id = p_store_id and s.deleted_at is null
  ) then
    raise exception 'store not found' using errcode = 'P0001';
  end if;

  insert into public.store_commission_overrides (
    store_id, commission_percent, note, updated_by
  )
  values (
    p_store_id, p_percent, nullif(trim(coalesce(p_note, '')), ''), v_uid
  )
  on conflict (store_id) do update
  set commission_percent = excluded.commission_percent,
      note = excluded.note,
      updated_by = excluded.updated_by,
      updated_at = timezone('utc', now())
  returning * into v_row;

  perform public.write_audit_log(
    'store_commission.set', 'store', p_store_id, p_note,
    jsonb_build_object('percent', p_percent)
  );

  return v_row;
end;
$$;

grant execute on function public.upsert_broadcast(
  uuid, text, text, text, text, text, text, int, text, timestamptz
) to authenticated;
grant execute on function public.send_broadcast(uuid) to authenticated;
grant execute on function public.cancel_broadcast(uuid) to authenticated;
grant execute on function public.update_platform_fees(int, int, jsonb)
  to authenticated;
grant execute on function public.set_store_commission(uuid, numeric, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Enable RLS on every table
-- -----------------------------------------------------------------------------

do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname not like 'pg_%'
  loop
    execute format('alter table public.%I enable row level security', r.relname);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Policies
-- -----------------------------------------------------------------------------

-- ===== Geo / catalog =====
create policy countries_public_read on public.countries
  for select to anon, authenticated using (true);

create policy cities_public_read on public.cities
  for select to anon, authenticated using (true);

create policy breeds_public_read on public.breeds
  for select to anon, authenticated
  using (deleted_at is null);

create policy breeds_staff_write on public.breeds
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ===== Profiles =====
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_staff())
  with check (id = auth.uid() or public.is_staff());

-- ===== Addresses =====
create policy addresses_own on public.addresses
  for all to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (profile_id = auth.uid() or public.is_staff());

-- ===== Pets + subtables =====
create policy pets_own on public.pets
  for all to authenticated
  using (owner_id = auth.uid() or public.is_staff())
  with check (owner_id = auth.uid() or public.is_staff());

create policy pet_allergies_own on public.pet_allergies
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.pets p
      where p.id = pet_id and p.owner_id = auth.uid()
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.pets p
      where p.id = pet_id and p.owner_id = auth.uid()
    )
  );

create policy pet_conditions_own on public.pet_conditions
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  );

create policy pet_vaccinations_own on public.pet_vaccinations
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  );

create policy pet_weights_own on public.pet_weights
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  );

create policy pet_medical_history_own on public.pet_medical_history
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  );

create policy pet_documents_own on public.pet_documents
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
  );

-- ===== Marketplace =====
create policy listings_select on public.listings
  for select to authenticated
  using (
    public.is_staff()
    or seller_profile_id = auth.uid()
    or (deleted_at is null and status = 'available')
  );

create policy listings_anon_select on public.listings
  for select to anon
  using (deleted_at is null and status = 'available');

create policy listings_insert_own on public.listings
  for insert to authenticated
  with check (seller_profile_id = auth.uid() or public.is_staff());

create policy listings_update_own on public.listings
  for update to authenticated
  using (seller_profile_id = auth.uid() or public.is_staff())
  with check (seller_profile_id = auth.uid() or public.is_staff());

create policy listings_delete_own on public.listings
  for delete to authenticated
  using (seller_profile_id = auth.uid() or public.is_staff());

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
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_profile_id = auth.uid()
    )
  );

create policy listing_documents_owner on public.listing_documents
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_profile_id = auth.uid()
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_profile_id = auth.uid()
    )
  );

create policy favorites_own on public.favorites
  for all to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (profile_id = auth.uid() or public.is_staff());

create policy kennels_select on public.kennels
  for select to anon, authenticated
  using (
    public.is_staff()
    or owner_id = auth.uid()
    or (deleted_at is null and is_verified = true)
  );

create policy kennels_write_owner on public.kennels
  for all to authenticated
  using (owner_id = auth.uid() or public.is_staff())
  with check (owner_id = auth.uid() or public.is_staff());

create policy kennel_breeds_select on public.kennel_breeds
  for select to anon, authenticated using (true);

create policy kennel_breeds_write on public.kennel_breeds
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  );

create policy kennel_parents_select on public.kennel_parents
  for select to anon, authenticated
  using (deleted_at is null or public.is_staff());

create policy kennel_parents_write on public.kennel_parents
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  );

create policy litters_select on public.litters
  for select to anon, authenticated
  using (deleted_at is null or public.is_staff());

create policy litters_write on public.litters
  for all to authenticated
  using (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  )
  with check (
    public.is_staff()
    or exists (select 1 from public.kennels k where k.id = kennel_id and k.owner_id = auth.uid())
  );

-- ===== Commerce =====
create policy stores_select on public.stores
  for select to anon, authenticated
  using (
    public.is_staff()
    or public.is_store_member(id)
    or (deleted_at is null and is_active = true and is_verified = true)
  );

create policy stores_write_members on public.stores
  for all to authenticated
  using (public.is_store_member(id) or public.is_staff())
  with check (owner_id = auth.uid() or public.is_store_member(id) or public.is_staff());

create policy store_members_select on public.store_members
  for select to authenticated
  using (profile_id = auth.uid() or public.is_store_member(store_id) or public.is_staff());

create policy store_members_write on public.store_members
  for all to authenticated
  using (
    public.is_staff()
    or public.is_store_member(store_id, array['owner','manager']::public.store_member_role[])
  )
  with check (
    public.is_staff()
    or public.is_store_member(store_id, array['owner','manager']::public.store_member_role[])
  );

create policy product_categories_select on public.product_categories
  for select to anon, authenticated
  using (
    deleted_at is null
    or public.is_store_member(store_id)
    or public.is_staff()
  );

create policy product_categories_write on public.product_categories
  for all to authenticated
  using (public.is_store_member(store_id) or public.is_staff())
  with check (public.is_store_member(store_id) or public.is_staff());

create policy products_select on public.products
  for select to anon, authenticated
  using (
    public.is_staff()
    or public.is_store_member(store_id)
    or (deleted_at is null and is_available and not is_draft)
  );

create policy products_write on public.products
  for all to authenticated
  using (public.is_store_member(store_id) or public.is_staff())
  with check (public.is_store_member(store_id) or public.is_staff());

create policy promotions_select on public.promotions
  for select to authenticated
  using (
    public.is_staff()
    or (deleted_at is null and is_enabled)
    or (store_id is not null and public.is_store_member(store_id))
  );

create policy promotions_write on public.promotions
  for all to authenticated
  using (
    public.is_staff()
    or (store_id is not null and public.is_store_member(store_id))
  )
  with check (
    public.is_staff()
    or (store_id is not null and public.is_store_member(store_id))
  );

create policy promotion_redemptions_select on public.promotion_redemptions
  for select to authenticated
  using (profile_id = auth.uid() or public.is_staff());

create policy carts_own on public.carts
  for all to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (profile_id = auth.uid() or public.is_staff());

create policy cart_items_own on public.cart_items
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.carts c
      where c.id = cart_id and c.profile_id = auth.uid()
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.carts c
      where c.id = cart_id and c.profile_id = auth.uid()
    )
  );

create policy orders_select on public.orders
  for select to authenticated
  using (
    public.is_staff()
    or customer_id = auth.uid()
    or public.is_store_member(store_id)
  );

create policy order_items_select on public.order_items
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.customer_id = auth.uid() or public.is_store_member(o.store_id))
    )
  );

create policy order_status_history_select on public.order_status_history
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.customer_id = auth.uid() or public.is_store_member(o.store_id))
    )
  );

create policy delivery_tracking_select on public.delivery_tracking
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.customer_id = auth.uid() or public.is_store_member(o.store_id))
    )
  );

create policy delivery_tracking_write on public.delivery_tracking
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.orders o
      where o.id = order_id and public.is_store_member(o.store_id)
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.orders o
      where o.id = order_id and public.is_store_member(o.store_id)
    )
  );

create policy order_issues_select on public.order_issues
  for select to authenticated
  using (
    public.is_staff()
    or customer_id = auth.uid()
    or public.is_store_member(store_id)
  );

create policy order_issues_insert on public.order_issues
  for insert to authenticated
  with check (customer_id = auth.uid() or public.is_staff());

create policy order_issues_update on public.order_issues
  for update to authenticated
  using (
    public.is_staff()
    or public.is_store_member(store_id)
    or customer_id = auth.uid()
  );

create policy pharmacists_select on public.pharmacists
  for select to authenticated
  using (public.is_store_member(store_id) or public.is_staff());

create policy pharmacists_write on public.pharmacists
  for all to authenticated
  using (public.is_store_member(store_id) or public.is_staff())
  with check (public.is_store_member(store_id) or public.is_staff());

create policy pharmacy_batches_store on public.pharmacy_batches
  for all to authenticated
  using (public.is_store_member(store_id) or public.is_staff())
  with check (public.is_store_member(store_id) or public.is_staff());

create policy prescriptions_select on public.prescriptions
  for select to authenticated
  using (
    public.is_staff()
    or customer_id = auth.uid()
    or public.is_store_member(store_id)
  );

create policy prescriptions_insert on public.prescriptions
  for insert to authenticated
  with check (customer_id = auth.uid() or public.is_staff());

create policy prescriptions_update on public.prescriptions
  for update to authenticated
  using (
    public.is_staff()
    or customer_id = auth.uid()
    or public.is_store_member(store_id)
  );

-- ===== Providers / SOS / places =====
create policy service_providers_select on public.service_providers
  for select to anon, authenticated
  using (
    public.is_staff()
    or public.is_provider_member(id)
    or (
      deleted_at is null
      and is_active
      and not is_suspended
      and is_verified = true
    )
  );

create policy service_providers_write on public.service_providers
  for all to authenticated
  using (public.is_provider_member(id) or public.is_staff())
  with check (owner_id = auth.uid() or public.is_provider_member(id) or public.is_staff());

create policy provider_members_select on public.provider_members
  for select to authenticated
  using (profile_id = auth.uid() or public.is_provider_member(provider_id) or public.is_staff());

create policy provider_members_write on public.provider_members
  for all to authenticated
  using (
    public.is_staff()
    or public.is_provider_member(provider_id, array['owner','manager']::public.provider_member_role[])
  )
  with check (
    public.is_staff()
    or public.is_provider_member(provider_id, array['owner','manager']::public.provider_member_role[])
  );

create policy provider_service_groups_select on public.provider_service_groups
  for select to anon, authenticated
  using (deleted_at is null or public.is_provider_member(provider_id) or public.is_staff());

create policy provider_service_groups_write on public.provider_service_groups
  for all to authenticated
  using (public.is_provider_member(provider_id) or public.is_staff())
  with check (public.is_provider_member(provider_id) or public.is_staff());

create policy provider_services_select on public.provider_services
  for select to anon, authenticated
  using (deleted_at is null or public.is_provider_member(provider_id) or public.is_staff());

create policy provider_services_write on public.provider_services
  for all to authenticated
  using (public.is_provider_member(provider_id) or public.is_staff())
  with check (public.is_provider_member(provider_id) or public.is_staff());

create policy provider_working_hours_select on public.provider_working_hours
  for select to anon, authenticated
  using (deleted_at is null or public.is_provider_member(provider_id) or public.is_staff());

create policy provider_working_hours_write on public.provider_working_hours
  for all to authenticated
  using (public.is_provider_member(provider_id) or public.is_staff())
  with check (public.is_provider_member(provider_id) or public.is_staff());

create policy adoption_pets_select on public.adoption_pets
  for select to authenticated
  using (
    public.is_staff()
    or public.is_provider_member(provider_id)
    or (deleted_at is null and status in ('available', 'pending'))
  );

create policy adoption_pets_write on public.adoption_pets
  for all to authenticated
  using (public.is_provider_member(provider_id) or public.is_staff())
  with check (public.is_provider_member(provider_id) or public.is_staff());

create policy adoption_applications_select on public.adoption_applications
  for select to authenticated
  using (
    public.is_staff()
    or applicant_id = auth.uid()
    or public.is_provider_member(provider_id)
  );

create policy adoption_applications_insert on public.adoption_applications
  for insert to authenticated
  with check (applicant_id = auth.uid());

create policy adoption_applications_update on public.adoption_applications
  for update to authenticated
  using (
    public.is_staff()
    or public.is_provider_member(provider_id)
    or applicant_id = auth.uid()
  );

create policy sos_partners_select on public.sos_partners
  for select to anon, authenticated
  using (
    public.is_staff()
    or public.is_sos_partner_member(id)
    or (deleted_at is null and is_active and is_verified = true)
  );

create policy sos_partners_write on public.sos_partners
  for all to authenticated
  using (public.is_sos_partner_member(id) or public.is_staff())
  with check (owner_id = auth.uid() or public.is_sos_partner_member(id) or public.is_staff());

create policy sos_partner_members_select on public.sos_partner_members
  for select to authenticated
  using (profile_id = auth.uid() or public.is_sos_partner_member(partner_id) or public.is_staff());

create policy sos_partner_members_write on public.sos_partner_members
  for all to authenticated
  using (
    public.is_staff()
    or public.is_sos_partner_member(partner_id, array['owner','manager']::public.sos_partner_member_role[])
  )
  with check (
    public.is_staff()
    or public.is_sos_partner_member(partner_id, array['owner','manager']::public.sos_partner_member_role[])
  );

create policy stray_reports_select on public.stray_reports
  for select to authenticated
  using (
    public.is_staff()
    or reporter_id = auth.uid()
    or (partner_id is not null and public.is_sos_partner_member(partner_id))
  );

create policy stray_reports_anon_select on public.stray_reports
  for select to anon
  using (deleted_at is null);

create policy stray_reports_insert on public.stray_reports
  for insert to authenticated
  with check (reporter_id = auth.uid() or public.is_staff());

create policy stray_reports_update on public.stray_reports
  for update to authenticated
  using (
    public.is_staff()
    or reporter_id = auth.uid()
    or (partner_id is not null and public.is_sos_partner_member(partner_id))
  );

create policy places_select on public.places
  for select to anon, authenticated
  using (deleted_at is null or public.is_staff());

create policy places_staff_write on public.places
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- ===== Lost & found =====
create policy lost_found_posts_select on public.lost_found_posts
  for select to authenticated
  using (
    public.is_staff()
    or poster_id = auth.uid()
    or (deleted_at is null and status <> 'hidden')
  );

create policy lost_found_posts_anon_select on public.lost_found_posts
  for select to anon
  using (deleted_at is null and status <> 'hidden');

create policy lost_found_posts_insert on public.lost_found_posts
  for insert to authenticated
  with check (poster_id = auth.uid() or public.is_staff());

create policy lost_found_posts_update on public.lost_found_posts
  for update to authenticated
  using (poster_id = auth.uid() or public.is_staff())
  with check (poster_id = auth.uid() or public.is_staff());

create policy lost_found_sightings_select on public.lost_found_sightings
  for select to authenticated
  using (
    public.is_staff()
    or reporter_id = auth.uid()
    or exists (
      select 1 from public.lost_found_posts p
      where p.id = post_id and p.poster_id = auth.uid()
    )
    or deleted_at is null
  );

create policy lost_found_sightings_anon_select on public.lost_found_sightings
  for select to anon
  using (deleted_at is null);

create policy lost_found_sightings_insert on public.lost_found_sightings
  for insert to authenticated
  with check (reporter_id = auth.uid() or public.is_staff());

create policy lost_found_sightings_update on public.lost_found_sightings
  for update to authenticated
  using (reporter_id = auth.uid() or public.is_staff());

-- ===== Chat (no client INSERT — start_conversation / send_message only) =====
create policy conversations_select on public.conversations
  for select to authenticated
  using (
    public.is_staff()
    or public.is_conversation_participant(id)
  );

create policy conversation_participants_select on public.conversation_participants
  for select to authenticated
  using (
    public.is_staff()
    or profile_id = auth.uid()
    or public.is_conversation_participant(conversation_id)
  );

create policy conversation_participants_update_own on public.conversation_participants
  for update to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (profile_id = auth.uid() or public.is_staff());

create policy messages_select on public.messages
  for select to authenticated
  using (
    public.is_staff()
    or public.is_conversation_participant(conversation_id)
  );

-- ===== Reviews / verifications / reports =====
create policy reviews_select on public.reviews
  for select to anon, authenticated
  using (
    public.is_staff()
    or author_id = auth.uid()
    or (deleted_at is null and not is_hidden)
  );

create policy reviews_update on public.reviews
  for update to authenticated
  using (
    public.is_staff()
    or author_id = auth.uid()
    or (
      target_type = 'store' and public.is_store_member(target_id)
    )
    or (
      target_type = 'provider' and public.is_provider_member(target_id)
    )
    or (
      target_type = 'kennel' and exists (
        select 1 from public.kennels k
        where k.id = target_id and k.owner_id = auth.uid()
      )
    )
  );

create policy verification_applications_select on public.verification_applications
  for select to authenticated
  using (applicant_id = auth.uid() or public.is_staff());

create policy verification_applications_insert on public.verification_applications
  for insert to authenticated
  with check (applicant_id = auth.uid());

create policy verification_applications_update on public.verification_applications
  for update to authenticated
  using (applicant_id = auth.uid() or public.is_staff());

create policy verification_documents_select on public.verification_documents
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.verification_applications a
      where a.id = application_id and a.applicant_id = auth.uid()
    )
  );

create policy verification_documents_write on public.verification_documents
  for all to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.verification_applications a
      where a.id = application_id and a.applicant_id = auth.uid()
    )
  )
  with check (
    public.is_staff()
    or exists (
      select 1 from public.verification_applications a
      where a.id = application_id and a.applicant_id = auth.uid()
    )
  );

create policy reports_select on public.reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff());

create policy reports_insert on public.reports
  for insert to authenticated
  with check (reporter_id = auth.uid() or public.is_staff());

create policy reports_update_staff on public.reports
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy moderation_actions_staff on public.moderation_actions
  for select to authenticated
  using (public.is_staff());

-- ===== Wallet / finance =====
create policy wallets_own on public.wallets
  for select to authenticated
  using (profile_id = auth.uid() or public.is_staff());

create policy wallet_transactions_own on public.wallet_transactions
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.profile_id = auth.uid()
    )
  );

create policy platform_fee_settings_select on public.platform_fee_settings
  for select to authenticated
  using (true);

create policy platform_fee_settings_staff on public.platform_fee_settings
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy store_commission_overrides_select on public.store_commission_overrides
  for select to authenticated
  using (public.is_store_member(store_id) or public.is_staff());

create policy store_commission_overrides_staff on public.store_commission_overrides
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy payouts_select on public.payouts
  for select to authenticated
  using (public.is_store_member(store_id) or public.is_staff());

create policy payout_orders_select on public.payout_orders
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.payouts p
      where p.id = payout_id and public.is_store_member(p.store_id)
    )
  );

create policy refunds_select on public.refunds
  for select to authenticated
  using (
    public.is_staff()
    or requested_by = auth.uid()
    or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.customer_id = auth.uid() or public.is_store_member(o.store_id))
    )
  );

-- ===== Notifications / CMS / audit =====
create policy notifications_own on public.notifications
  for all to authenticated
  using (profile_id = auth.uid() or public.is_staff())
  with check (profile_id = auth.uid() or public.is_staff());

create policy broadcasts_select on public.broadcasts
  for select to authenticated
  using (public.is_staff() or (deleted_at is null and status = 'sent'));

create policy broadcasts_staff on public.broadcasts
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy cms_banners_select on public.cms_banners
  for select to anon, authenticated
  using (
    public.is_staff()
    or (
      deleted_at is null
      and is_enabled
      and (starts_at is null or starts_at <= timezone('utc', now()))
      and (ends_at is null or ends_at >= timezone('utc', now()))
    )
  );

create policy cms_banners_staff on public.cms_banners
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

create policy audit_log_staff_select on public.audit_log
  for select to authenticated
  using (public.is_staff());

-- -----------------------------------------------------------------------------
-- Notes
-- -----------------------------------------------------------------------------
-- • service_role bypasses RLS (Supabase admin / Edge Functions).
-- • Security definer RPCs run as owner and enforce their own auth checks.
-- • Private columns use GRANT SELECT (col list) — never table SELECT + REVOKE col.
-- • Exact location/phone via get_*_location / get_lost_found_phone.
-- • Entity linking for verifications only in decide_verification (GUC gated).
-- • 2g seeds data with service_role / postgres.
