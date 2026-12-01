-- Phase 4h: review_prescription RPC for pharmacy vendors.
-- Only pharmacist / owner / manager members may approve or reject.
-- Records reviewed_at (+ reviewed_by_pharmacist_id when the actor has a pharmacists row).
-- Also grant allow_rating_update() so kennel/store rating protect triggers can short-circuit
-- safely for ordinary vendor UPDATEs (function only reads a session GUC).

grant execute on function public.allow_rating_update() to authenticated;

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
  v_can_review boolean;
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

  v_can_review := public.is_staff()
    or public.is_store_member(
      v_rx.store_id,
      array['pharmacist', 'owner', 'manager']::public.store_member_role[]
    );

  if not v_can_review then
    raise exception 'prescription review requires pharmacist/owner/manager'
      using errcode = '42501';
  end if;

  if v_rx.status is distinct from 'pending' then
    raise exception 'prescription already reviewed (%)' , v_rx.status
      using errcode = 'P0001';
  end if;

  select ph.id into v_pharmacist_id
  from public.pharmacists ph
  where ph.store_id = v_rx.store_id
    and ph.profile_id = v_uid
    and ph.deleted_at is null
  order by ph.is_on_shift desc, ph.created_at asc
  limit 1;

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

  return v_rx;
end;
$$;

comment on function public.review_prescription(uuid, public.prescription_status, text) is
  'SECURITY DEFINER: pharmacy vendor (pharmacist/owner/manager) approves or rejects a pending prescription.';

grant execute on function public.review_prescription(uuid, public.prescription_status, text)
  to authenticated;

revoke execute on function public.review_prescription(uuid, public.prescription_status, text)
  from anon, public;
