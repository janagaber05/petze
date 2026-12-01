-- Phase 4j: Admin panel RPCs (staff = admin|moderator; admin-only where noted).
-- All mutating RPCs call write_audit_log.

-- -----------------------------------------------------------------------------
-- 0. profiles: suspend fields
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists suspended_at timestamptz,
  add column if not exists suspend_reason text;

alter table public.kennels
  add column if not exists is_suspended boolean not null default false;

alter table public.sos_partners
  add column if not exists is_suspended boolean not null default false;

-- -----------------------------------------------------------------------------
-- 1. Dashboard counts
-- -----------------------------------------------------------------------------

create or replace function public.admin_dashboard_counts()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
stable
as $$
declare
  v_today date := (timezone('utc', now()))::date;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', (
      select count(*)::int from public.profiles
      where deleted_at is null and suspended_at is null
    ),
    'orders_today', (
      select count(*)::int from public.orders
      where deleted_at is null
        and (created_at at time zone 'utc')::date = v_today
    ),
    'gmv_delivered_today', (
      select coalesce(sum(total_amount), 0)::int from public.orders
      where deleted_at is null
        and status = 'delivered'
        and (created_at at time zone 'utc')::date = v_today
    ),
    'pending_approvals', (
      select count(*)::int from public.verification_applications
      where deleted_at is null and status = 'pending'
    ),
    'open_reports', (
      select count(*)::int from public.reports
      where deleted_at is null and status in ('new', 'in_review')
    ),
    'sos_reports_new', (
      select count(*)::int from public.stray_reports
      where deleted_at is null and status = 'new'
    )
  );
end;
$$;

grant execute on function public.admin_dashboard_counts() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Pharmacist license
-- -----------------------------------------------------------------------------

create or replace function public.verify_pharmacist_license(
  p_pharmacist_id uuid,
  p_verified boolean,
  p_reason text default null
)
returns public.pharmacists
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.pharmacists%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_verified is not true
     and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reason required when rejecting license' using errcode = 'P0001';
  end if;

  update public.pharmacists
  set is_license_verified = coalesce(p_verified, false),
      updated_at = timezone('utc', now())
  where id = p_pharmacist_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'pharmacist not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    case when p_verified then 'pharmacist.verify' else 'pharmacist.reject' end,
    'pharmacist',
    p_pharmacist_id,
    p_reason,
    jsonb_build_object('is_license_verified', v_row.is_license_verified)
  );

  return v_row;
end;
$$;

grant execute on function public.verify_pharmacist_license(uuid, boolean, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Entity verify / suspend toggles
-- -----------------------------------------------------------------------------

create or replace function public.admin_set_store_flags(
  p_store_id uuid,
  p_is_verified boolean default null,
  p_is_suspended boolean default null,
  p_reason text default null
)
returns public.stores
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.stores%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.stores
  set is_verified = coalesce(p_is_verified, is_verified),
      is_suspended = coalesce(p_is_suspended, is_suspended),
      updated_at = timezone('utc', now())
  where id = p_store_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'store not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'store.flags',
    'store',
    p_store_id,
    p_reason,
    jsonb_build_object(
      'is_verified', v_row.is_verified,
      'is_suspended', v_row.is_suspended
    )
  );

  return v_row;
end;
$$;

create or replace function public.admin_set_provider_flags(
  p_provider_id uuid,
  p_is_verified boolean default null,
  p_is_suspended boolean default null,
  p_reason text default null
)
returns public.service_providers
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.service_providers%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.service_providers
  set is_verified = coalesce(p_is_verified, is_verified),
      is_suspended = coalesce(p_is_suspended, is_suspended),
      updated_at = timezone('utc', now())
  where id = p_provider_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'provider not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'provider.flags',
    'provider',
    p_provider_id,
    p_reason,
    jsonb_build_object(
      'is_verified', v_row.is_verified,
      'is_suspended', v_row.is_suspended
    )
  );

  return v_row;
end;
$$;

create or replace function public.admin_set_kennel_flags(
  p_kennel_id uuid,
  p_is_verified boolean default null,
  p_is_suspended boolean default null,
  p_reason text default null
)
returns public.kennels
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.kennels%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.kennels
  set is_verified = coalesce(p_is_verified, is_verified),
      is_suspended = coalesce(p_is_suspended, is_suspended),
      updated_at = timezone('utc', now())
  where id = p_kennel_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'kennel not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'kennel.flags',
    'kennel',
    p_kennel_id,
    p_reason,
    jsonb_build_object(
      'is_verified', v_row.is_verified,
      'is_suspended', v_row.is_suspended
    )
  );

  return v_row;
end;
$$;

create or replace function public.admin_set_sos_partner_flags(
  p_partner_id uuid,
  p_is_verified boolean default null,
  p_is_suspended boolean default null,
  p_is_active boolean default null,
  p_reason text default null
)
returns public.sos_partners
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.sos_partners%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.sos_partners
  set is_verified = coalesce(p_is_verified, is_verified),
      is_suspended = coalesce(p_is_suspended, is_suspended),
      is_active = coalesce(p_is_active, is_active),
      updated_at = timezone('utc', now())
  where id = p_partner_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'sos partner not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'sos_partner.flags',
    'sos_partner',
    p_partner_id,
    p_reason,
    jsonb_build_object(
      'is_verified', v_row.is_verified,
      'is_suspended', v_row.is_suspended,
      'is_active', v_row.is_active
    )
  );

  return v_row;
end;
$$;

grant execute on function public.admin_set_store_flags(uuid, boolean, boolean, text)
  to authenticated;
grant execute on function public.admin_set_provider_flags(uuid, boolean, boolean, text)
  to authenticated;
grant execute on function public.admin_set_kennel_flags(uuid, boolean, boolean, text)
  to authenticated;
grant execute on function public.admin_set_sos_partner_flags(uuid, boolean, boolean, boolean, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Marketplace listing moderation
-- -----------------------------------------------------------------------------

create or replace function public.moderate_listing(
  p_listing_id uuid,
  p_status public.listing_status,
  p_reason text default null
)
returns public.listings
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.listings%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_status not in (
    'available'::public.listing_status,
    'hidden'::public.listing_status,
    'draft'::public.listing_status
  ) then
    raise exception 'invalid moderation status' using errcode = 'P0001';
  end if;

  if p_status = 'hidden'
     and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'reason required to hide/reject listing' using errcode = 'P0001';
  end if;

  update public.listings
  set status = p_status,
      moderated_by = v_uid,
      moderated_at = timezone('utc', now()),
      rejection_reason = case
        when p_status = 'hidden' then trim(p_reason)
        else null
      end,
      published_at = case
        when p_status = 'available' then coalesce(published_at, timezone('utc', now()))
        else published_at
      end,
      updated_at = timezone('utc', now())
  where id = p_listing_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'listing not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'listing.moderate',
    'listing',
    p_listing_id,
    p_reason,
    jsonb_build_object('status', p_status)
  );

  return v_row;
end;
$$;

grant execute on function public.moderate_listing(uuid, public.listing_status, text)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Reviews + lost & found hide/unhide
-- -----------------------------------------------------------------------------

create or replace function public.set_review_hidden(
  p_review_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns public.reviews
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.reviews%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  update public.reviews
  set is_hidden = coalesce(p_hidden, false),
      updated_at = timezone('utc', now())
  where id = p_review_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'review not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    case when p_hidden then 'review.hide' else 'review.unhide' end,
    'review',
    p_review_id,
    p_reason,
    jsonb_build_object('is_hidden', v_row.is_hidden)
  );

  return v_row;
end;
$$;

create or replace function public.set_lost_found_hidden(
  p_post_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns public.lost_found_posts
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.lost_found_posts%rowtype;
  v_status public.lost_found_status;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  v_status := case
    when p_hidden then 'hidden'::public.lost_found_status
    else 'active'::public.lost_found_status
  end;

  update public.lost_found_posts
  set status = v_status,
      updated_at = timezone('utc', now())
  where id = p_post_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'lost_found post not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    case when p_hidden then 'lost_found.hide' else 'lost_found.unhide' end,
    'lost_found',
    p_post_id,
    p_reason,
    jsonb_build_object('status', v_status)
  );

  return v_row;
end;
$$;

grant execute on function public.set_review_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.set_lost_found_hidden(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Reports → resolve + moderation_actions
-- -----------------------------------------------------------------------------

create or replace function public.resolve_report(
  p_report_id uuid,
  p_status public.report_status,
  p_action text,
  p_note text default null
)
returns public.reports
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reports%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_status not in (
    'resolved'::public.report_status,
    'dismissed'::public.report_status,
    'in_review'::public.report_status
  ) then
    raise exception 'invalid report status' using errcode = 'P0001';
  end if;

  if nullif(trim(coalesce(p_action, '')), '') is null then
    raise exception 'moderation action required' using errcode = 'P0001';
  end if;

  update public.reports
  set status = p_status,
      resolved_by = case
        when p_status in ('resolved', 'dismissed') then v_uid
        else resolved_by
      end,
      resolved_at = case
        when p_status in ('resolved', 'dismissed') then timezone('utc', now())
        else resolved_at
      end,
      resolution_note = nullif(trim(coalesce(p_note, '')), ''),
      updated_at = timezone('utc', now())
  where id = p_report_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'report not found' using errcode = 'P0001';
  end if;

  insert into public.moderation_actions (
    report_id, actor_id, action, target_type, target_id, note
  )
  values (
    v_row.id, v_uid, trim(p_action), v_row.target_type, v_row.target_id,
    nullif(trim(coalesce(p_note, '')), '')
  );

  perform public.write_audit_log(
    'report.resolve',
    'report',
    p_report_id,
    p_note,
    jsonb_build_object('status', p_status, 'action', p_action)
  );

  return v_row;
end;
$$;

grant execute on function public.resolve_report(
  uuid, public.report_status, text, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. User suspend / restore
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

  update public.profiles
  set suspended_at = timezone('utc', now()),
      suspend_reason = nullif(trim(coalesce(p_reason, '')), ''),
      updated_at = timezone('utc', now())
  where id = p_profile_id
  returning * into v_row;

  perform public.write_audit_log(
    'user.suspend', 'profile', p_profile_id, p_reason, '{}'::jsonb
  );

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

  update public.profiles
  set suspended_at = null,
      suspend_reason = null,
      updated_at = timezone('utc', now())
  where id = p_profile_id
    and deleted_at is null
  returning * into v_row;

  if not found then
    raise exception 'profile not found' using errcode = 'P0001';
  end if;

  perform public.write_audit_log(
    'user.restore', 'profile', p_profile_id, null, '{}'::jsonb
  );

  return v_row;
end;
$$;

grant execute on function public.suspend_user(uuid, text) to authenticated;
grant execute on function public.restore_user(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. set_store_commission → admin only (was staff)
-- -----------------------------------------------------------------------------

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
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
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

-- -----------------------------------------------------------------------------
-- 9. transition_order_status: audit when staff transitions
--    (wrap via thin helper — patch existing body with audit at end for staff)
-- -----------------------------------------------------------------------------

create or replace function public.staff_transition_order(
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
  v_row public.orders%rowtype;
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  v_row := public.transition_order_status(p_order_id, p_to_status, p_note);

  perform public.write_audit_log(
    'order.transition',
    'order',
    p_order_id,
    p_note,
    jsonb_build_object('to_status', p_to_status)
  );

  return v_row;
end;
$$;

grant execute on function public.staff_transition_order(
  uuid, public.order_status, text
) to authenticated;
