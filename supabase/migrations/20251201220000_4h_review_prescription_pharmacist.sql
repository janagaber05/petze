-- Phase 4h fix: tighten review_prescription approve gate.
-- APPROVE: verified licensed pharmacist for this store (profile_id = auth.uid()),
--          or platform staff (who still must attach a store pharmacist id).
-- REJECT: verified pharmacist, owner, manager, or staff.

create or replace function public.review_prescription(
  p_prescription_id uuid,
  p_status public.prescription_status,
  p_reason text default null
)
returns public.prescriptions
language plpgsql
security definer
set search_path = public, extensions
as $$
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

  -- Caller's verified, unexpired pharmacists row for this store (if any).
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
    if v_is_staff then
      -- Staff may approve, but must attribute a verified licensed pharmacist.
      if v_pharmacist_id is null then
        select ph.id into v_pharmacist_id
        from public.pharmacists ph
        where ph.store_id = v_rx.store_id
          and ph.is_license_verified = true
          and ph.license_expires_on is not null
          and ph.license_expires_on >= v_today
          and ph.deleted_at is null
        order by ph.is_on_shift desc, ph.created_at asc
        limit 1;
      end if;
      if v_pharmacist_id is null then
        raise exception 'only a verified licensed pharmacist can approve'
          using errcode = '42501';
      end if;
    elsif v_pharmacist_id is null then
      raise exception 'only a verified licensed pharmacist can approve'
        using errcode = '42501';
    end if;
  else
    -- reject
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
    reviewed_by_pharmacist_id = case
      when p_status = 'approved' then v_pharmacist_id
      else v_pharmacist_id
    end,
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

comment on function public.review_prescription(uuid, public.prescription_status, text) is
  'SECURITY DEFINER: approve requires verified licensed pharmacist (staff may approve and attribute one); reject allows verified pharmacist/owner/manager/staff.';
