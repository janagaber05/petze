-- Phase 4i: provider_members hierarchy guard + verify_medical_record RPC.

-- -----------------------------------------------------------------------------
-- guard_provider_members — same rules as guard_store_members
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
    v_target_privileged := v_old_role in ('owner', 'manager');
  elsif tg_op = 'UPDATE'
        and old.deleted_at is null
        and new.deleted_at is not null then
    v_removing := true;
    v_target_privileged := v_old_role in ('owner', 'manager');
  else
    v_target_privileged :=
      coalesce(v_new_role, v_old_role) in ('owner', 'manager')
      or coalesce(v_old_role, v_new_role) in ('owner', 'manager');
  end if;

  if v_target_privileged and not v_staff and v_actor <> 'owner' then
    raise exception 'only provider owner can manage owner/manager memberships'
      using errcode = '42501';
  end if;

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
  'Enforces provider membership hierarchy, no self-role-change, and last-owner retention.';

drop trigger if exists provider_members_guard on public.provider_members;
create trigger provider_members_guard
  before insert or update or delete on public.provider_members
  for each row execute function public.guard_provider_members();

revoke all on function public.guard_provider_members() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- verify_medical_record — vet provider members only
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
  v_provider_id uuid;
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

  -- Prefer an existing verified_by_provider_id if the caller is a member of it;
  -- otherwise use the caller's first verified vet membership.
  if v_row.verified_by_provider_id is not null
     and public.is_provider_member(v_row.verified_by_provider_id) then
    v_provider_id := v_row.verified_by_provider_id;
  else
    select sp.id into v_provider_id
    from public.provider_members pm
    join public.service_providers sp on sp.id = pm.provider_id
    where pm.profile_id = v_uid
      and pm.deleted_at is null
      and sp.deleted_at is null
      and sp.provider_type = 'vet'
      and sp.is_verified = true
      and sp.is_active = true
      and sp.is_suspended = false
    order by case when pm.member_role = 'owner' then 0
                  when pm.member_role = 'manager' then 1
                  else 2 end,
             pm.created_at asc
    limit 1;
  end if;

  if v_provider_id is null then
    raise exception 'verify_medical_record requires membership in a verified vet provider'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.service_providers sp
    where sp.id = v_provider_id
      and sp.provider_type = 'vet'
      and sp.is_verified = true
      and sp.deleted_at is null
  ) then
    raise exception 'provider is not a verified vet' using errcode = '42501';
  end if;

  update public.pet_medical_history
  set is_verified = true,
      verified_by_provider_id = v_provider_id,
      updated_at = timezone('utc', now())
  where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.verify_medical_record(uuid) is
  'SECURITY DEFINER: verified vet provider member marks a pet_medical_history row verified.';

grant execute on function public.verify_medical_record(uuid) to authenticated;

revoke execute on function public.verify_medical_record(uuid) from anon, public;
