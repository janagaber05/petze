-- Allow owner soft-delete (deleted_at only) on verified medical history rows.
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

  -- Soft delete / restore: trust columns unchanged — always allow.
  if tg_op = 'UPDATE'
     and new.is_verified is not distinct from old.is_verified
     and new.verified_by_provider_id is not distinct from old.verified_by_provider_id
     and new.deleted_at is distinct from old.deleted_at then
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
  'Non-staff: verification via is_provider_member; owner inserts unverified; soft-delete of verified rows allowed.';
