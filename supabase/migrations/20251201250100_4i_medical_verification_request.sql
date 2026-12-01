-- Phase 4i fix (part 2): medical record verification requests.
-- Requires 20251201250000 (provider_member_role 'vet').
-- requested_provider_id + request/verify/reject RPCs; guard treats vet as privileged.

-- -----------------------------------------------------------------------------
-- 1. Columns on pet_medical_history
-- -----------------------------------------------------------------------------

alter table public.pet_medical_history
  add column if not exists requested_provider_id uuid
    references public.service_providers (id),
  add column if not exists verification_reject_reason text,
  add column if not exists verification_requested_at timestamptz;

create index if not exists pet_medical_history_requested_provider_id_idx
  on public.pet_medical_history (requested_provider_id)
  where requested_provider_id is not null
    and is_verified is not true
    and deleted_at is null;

-- -----------------------------------------------------------------------------
-- 3. guard_provider_members — treat 'vet' as privileged (owner-only)
-- -----------------------------------------------------------------------------

create or replace function public.guard_provider_members()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean := public.is_service_role() or public.is_staff();
  v_actor public.provider_member_role;
  v_provider_id uuid;
  v_old_role public.provider_member_role;
  v_new_role public.provider_member_role;
  v_target_privileged boolean;
  v_removing boolean := false;
  v_other_owners int;
  v_owner_id uuid;
begin
  if public.is_service_role() then
    return coalesce(new, old);
  end if;

  v_provider_id := coalesce(new.provider_id, old.provider_id);
  v_old_role := old.member_role;
  v_new_role := new.member_role;

  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Bootstrap: owner row created by providers_insert_owner_member / sync.
  if tg_op = 'INSERT'
     and v_new_role = 'owner'
     and new.profile_id = v_uid then
    select sp.owner_id into v_owner_id
    from public.service_providers sp
    where sp.id = v_provider_id;
    if v_owner_id = v_uid then
      return new;
    end if;
  end if;

  select pm.member_role
    into v_actor
  from public.provider_members pm
  where pm.provider_id = v_provider_id
    and pm.profile_id = v_uid
    and pm.deleted_at is null;

  if not v_staff and v_actor is null then
    raise exception 'not a provider member' using errcode = '42501';
  end if;

  if not v_staff and v_actor not in ('owner', 'manager') then
    raise exception 'owner/manager only' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE'
     and new.profile_id = v_uid
     and v_new_role is distinct from v_old_role then
    raise exception 'cannot change your own member_role'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    v_removing := true;
    v_target_privileged := v_old_role in ('owner', 'manager', 'vet');
  elsif tg_op = 'UPDATE'
        and old.deleted_at is null
        and new.deleted_at is not null then
    v_removing := true;
    v_target_privileged := v_old_role in ('owner', 'manager', 'vet');
  else
    v_target_privileged :=
      coalesce(v_new_role, v_old_role) in ('owner', 'manager', 'vet')
      or coalesce(v_old_role, v_new_role) in ('owner', 'manager', 'vet');
  end if;

  if v_target_privileged and not v_staff and v_actor <> 'owner' then
    raise exception 'only provider owner can manage owner/manager/vet memberships'
      using errcode = '42501';
  end if;

  -- Managers may only add/remove staff (not vet / owner / manager).
  if not v_staff
     and v_actor = 'manager'
     and (
       coalesce(v_new_role, 'staff') <> 'staff'
       or coalesce(v_old_role, 'staff') <> 'staff'
     ) then
    raise exception 'managers may only add/remove staff'
      using errcode = '42501';
  end if;

  if (
       (v_removing and v_old_role = 'owner')
       or (
         tg_op = 'UPDATE'
         and v_old_role = 'owner'
         and v_new_role is distinct from 'owner'
         and (new.deleted_at is null)
       )
     ) then
    select count(*)::int
      into v_other_owners
    from public.provider_members pm
    where pm.provider_id = v_provider_id
      and pm.member_role = 'owner'
      and pm.deleted_at is null
      and pm.id is distinct from old.id;

    if coalesce(v_other_owners, 0) < 1 then
      raise exception 'provider must keep at least one owner'
        using errcode = 'P0001';
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

comment on function public.guard_provider_members() is
  'Enforces provider membership hierarchy; vet is privileged (owner-only); managers staff-only.';

-- -----------------------------------------------------------------------------
-- 4. Trust trigger — owner may set/clear requested_provider_id while unverified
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
  'Non-staff: verification via is_provider_member; owner may set/clear requested_provider_id while unverified; soft-delete of verified rows when only deleted_at changes; restore is staff-only.';

-- -----------------------------------------------------------------------------
-- 5. request_record_verification — pet owner only
-- -----------------------------------------------------------------------------

create or replace function public.request_record_verification(
  p_record_id uuid,
  p_provider_id uuid
)
returns public.pet_medical_history
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.pet_medical_history%rowtype;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if p_provider_id is null then
    raise exception 'provider required' using errcode = 'P0001';
  end if;

  select * into v_row
  from public.pet_medical_history
  where id = p_record_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'medical record not found' using errcode = 'P0001';
  end if;

  select p.owner_id into v_owner
  from public.pets p
  where p.id = v_row.pet_id
    and p.deleted_at is null;

  if v_owner is distinct from v_uid then
    raise exception 'only pet owner can request verification' using errcode = '42501';
  end if;

  if v_row.is_verified is true then
    raise exception 'record already verified' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.service_providers sp
    where sp.id = p_provider_id
      and sp.provider_type = 'vet'
      and sp.is_verified = true
      and sp.is_active = true
      and sp.is_suspended = false
      and sp.deleted_at is null
  ) then
    raise exception 'provider must be a verified active vet' using errcode = 'P0001';
  end if;

  update public.pet_medical_history
  set requested_provider_id = p_provider_id,
      verification_requested_at = timezone('utc', now()),
      verification_reject_reason = null,
      updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.request_record_verification(uuid, uuid) is
  'SECURITY DEFINER: pet owner asks a verified active vet clinic to verify a medical record.';

grant execute on function public.request_record_verification(uuid, uuid) to authenticated;
revoke execute on function public.request_record_verification(uuid, uuid) from anon, public;

-- -----------------------------------------------------------------------------
-- 6. verify_medical_record — only requested clinic, roles owner/manager/vet
-- -----------------------------------------------------------------------------

create or replace function public.verify_medical_record(p_record_id uuid)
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

  select * into v_row
  from public.pet_medical_history
  where id = p_record_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'medical record not found' using errcode = 'P0001';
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

comment on function public.verify_medical_record(uuid) is
  'SECURITY DEFINER: owner/manager/vet of requested_provider_id marks the record verified.';

grant execute on function public.verify_medical_record(uuid) to authenticated;
revoke execute on function public.verify_medical_record(uuid) from anon, public;

-- -----------------------------------------------------------------------------
-- 7. reject_record_verification — same clinic gate
-- -----------------------------------------------------------------------------

create or replace function public.reject_record_verification(
  p_record_id uuid,
  p_reason text default null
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

  select * into v_row
  from public.pet_medical_history
  where id = p_record_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'medical record not found' using errcode = 'P0001';
  end if;

  if v_row.is_verified is true then
    raise exception 'record already verified' using errcode = 'P0001';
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
    raise exception 'reject_record_verification requires owner/manager/vet of requested provider'
      using errcode = '42501';
  end if;

  update public.pet_medical_history
  set requested_provider_id = null,
      verification_requested_at = null,
      verification_reject_reason = nullif(trim(coalesce(p_reason, '')), ''),
      updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.reject_record_verification(uuid, text) is
  'SECURITY DEFINER: requested clinic owner/manager/vet rejects; clears request so owner may re-request.';

grant execute on function public.reject_record_verification(uuid, text) to authenticated;
revoke execute on function public.reject_record_verification(uuid, text) from anon, public;

-- -----------------------------------------------------------------------------
-- 8. list_provider_verification_requests — clinic inbox
-- -----------------------------------------------------------------------------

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
  created_at timestamptz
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
    h.created_at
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
  'SECURITY DEFINER: pending medical verification requests for a clinic.';

grant execute on function public.list_provider_verification_requests(uuid) to authenticated;
revoke execute on function public.list_provider_verification_requests(uuid)
  from anon, public;
