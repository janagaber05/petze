-- Phase 4i last fix:
-- 1) Owner cannot edit content while a verification request is pending
--    (only cancel by clearing requested_provider_id, or soft-delete).
-- 2) verify_medical_record(p_record_id, p_expected_updated_at) optimistic lock.

-- -----------------------------------------------------------------------------
-- 1. Trust trigger
-- -----------------------------------------------------------------------------

create or replace function public.protect_pet_medical_history_trust()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if public.is_service_role() or public.is_staff() then
    return new;
  end if;

  -- Soft delete: only when flipping null → non-null deleted_at and no other
  -- content/trust columns change (ignore updated_at churn).
  if tg_op = 'UPDATE'
     and old.deleted_at is null
     and new.deleted_at is not null
     and (to_jsonb(new) - 'deleted_at' - 'updated_at')
         = (to_jsonb(old) - 'deleted_at' - 'updated_at') then
    return new;
  end if;

  -- Restore (deleted_at → null) is staff-only (service_role/staff already returned).
  if tg_op = 'UPDATE'
     and old.deleted_at is not null
     and new.deleted_at is null then
    raise exception 'pet_medical_history restore requires staff'
      using errcode = '42501';
  end if;

  -- Pet owner may set/clear requested_provider_id (and related request fields)
  -- while the record stays unverified; verified_* trust flags must not change.
  -- This is how owners request verification or cancel a pending request.
  if tg_op = 'UPDATE'
     and old.is_verified is not true
     and new.is_verified is not true
     and new.verified_by_provider_id is not distinct from old.verified_by_provider_id
     and (to_jsonb(new)
            - 'requested_provider_id'
            - 'verification_reject_reason'
            - 'verification_requested_at'
            - 'updated_at')
         = (to_jsonb(old)
            - 'requested_provider_id'
            - 'verification_reject_reason'
            - 'verification_requested_at'
            - 'updated_at')
     and exists (
       select 1 from public.pets p
       where p.id = new.pet_id and p.owner_id = auth.uid()
     ) then
    return new;
  end if;

  -- Pending request: owner may not edit content (cancel/soft-delete handled above).
  if tg_op = 'UPDATE'
     and old.requested_provider_id is not null
     and old.is_verified is not true
     and exists (
       select 1 from public.pets p
       where p.id = old.pet_id and p.owner_id = auth.uid()
     )
     and not public.is_provider_member(old.requested_provider_id) then
    raise exception
      'cannot edit medical record while verification is pending — cancel the request first'
      using errcode = 'P0001';
  end if;

  -- Non-staff: verification claims require membership of the verifying provider.
  if new.is_verified is true then
    if new.verified_by_provider_id is null
       or not public.is_provider_member(new.verified_by_provider_id) then
      raise exception
        'pet_medical_history.is_verified requires is_provider_member(verified_by_provider_id)';
    end if;
  elsif new.verified_by_provider_id is not null then
    if not public.is_provider_member(new.verified_by_provider_id) then
      raise exception
        'pet_medical_history.verified_by_provider_id requires provider membership';
    end if;
  end if;

  -- Owners always insert unverified (provider members may still set verified above).
  if tg_op = 'INSERT' and new.is_verified is not true then
    new.is_verified := false;
  end if;

  return new;
end;
$$;

comment on function public.protect_pet_medical_history_trust() is
  'Non-staff: verification via is_provider_member; owner may request/cancel via requested_provider_id only; content edits blocked while request pending; soft-delete when only deleted_at changes; restore staff-only.';

-- -----------------------------------------------------------------------------
-- 2. verify_medical_record — add optimistic lock on updated_at
-- -----------------------------------------------------------------------------

drop function if exists public.verify_medical_record(uuid);

create or replace function public.verify_medical_record(
  p_record_id uuid,
  p_expected_updated_at timestamptz
)
returns public.pet_medical_history
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.pet_medical_history%rowtype;
  v_role public.provider_member_role;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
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

comment on function public.verify_medical_record(uuid, timestamptz) is
  'SECURITY DEFINER: owner/manager/vet of requested_provider_id verifies; fails if updated_at changed since load.';

grant execute on function public.verify_medical_record(uuid, timestamptz) to authenticated;
revoke execute on function public.verify_medical_record(uuid, timestamptz) from anon, public;

-- -----------------------------------------------------------------------------
-- 3. list_provider_verification_requests — include updated_at for optimistic lock
-- -----------------------------------------------------------------------------

drop function if exists public.list_provider_verification_requests(uuid);

create or replace function public.list_provider_verification_requests(p_provider_id uuid)
returns table (
  id uuid,
  pet_id uuid,
  pet_name text,
  record_type public.medical_record_type,
  occurred_on date,
  vet_name text,
  note_en text,
  note_ar text,
  requested_provider_id uuid,
  verification_requested_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
stable
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not public.is_provider_member(
       p_provider_id,
       array['owner', 'manager', 'vet']::public.provider_member_role[]
     ) then
    raise exception 'owner/manager/vet only' using errcode = '42501';
  end if;

  return query
  select
    h.id,
    h.pet_id,
    p.name::text as pet_name,
    h.record_type,
    h.occurred_on,
    h.vet_name,
    h.note_en,
    h.note_ar,
    h.requested_provider_id,
    h.verification_requested_at,
    h.created_at,
    h.updated_at
  from public.pet_medical_history h
  join public.pets p on p.id = h.pet_id
  where h.requested_provider_id = p_provider_id
    and h.is_verified is not true
    and h.deleted_at is null
    and p.deleted_at is null
  order by h.verification_requested_at desc nulls last, h.created_at desc;
end;
$$;

comment on function public.list_provider_verification_requests(uuid) is
  'SECURITY DEFINER: pending medical verification requests for a clinic (includes updated_at).';

grant execute on function public.list_provider_verification_requests(uuid) to authenticated;
revoke execute on function public.list_provider_verification_requests(uuid)
  from anon, public;
