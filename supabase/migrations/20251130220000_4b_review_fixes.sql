-- Phase 4b review fixes:
-- 1) Soft-delete on verified pet_medical_history: only when every column except
--    deleted_at / updated_at is unchanged; restore is staff-only.
-- 2) listing_documents public SELECT: authenticated only (revoke anon).

-- -----------------------------------------------------------------------------
-- 1. protect_pet_medical_history_trust soft-delete path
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
  'Non-staff: verification via is_provider_member; owner soft-delete of verified rows when only deleted_at changes; restore is staff-only.';

-- -----------------------------------------------------------------------------
-- 2. listing_documents: authenticated buyers only (no anon)
-- -----------------------------------------------------------------------------

drop policy if exists listing_documents_public_select on public.listing_documents;

create policy listing_documents_public_select on public.listing_documents
  for select to authenticated
  using (
    deleted_at is null
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.deleted_at is null
        and (
          l.status = 'available'::public.listing_status
          or l.seller_profile_id = auth.uid()
          or public.is_staff()
        )
    )
  );

revoke select on table public.listing_documents from anon;
