-- Phase 4g: store_members hierarchy guard + stronger store trust columns.
-- - Only owner/staff may mutate owner/manager memberships
-- - Managers may only add/remove staff + pharmacist
-- - Nobody may change their own member_role
-- - A store must always retain ≥1 owner
-- - store_type / is_suspended (and trust flags) are staff-only

-- -----------------------------------------------------------------------------
-- stores.is_suspended (staff-managed trust flag)
-- -----------------------------------------------------------------------------

alter table public.stores
  add column if not exists is_suspended boolean not null default false;

comment on column public.stores.is_suspended is
  'Staff-only: suspended stores are hidden from public browse.';

-- Public browse: hide suspended stores (members/staff still see them).
drop policy if exists stores_select on public.stores;
create policy stores_select on public.stores
  for select to anon, authenticated
  using (
    public.is_staff()
    or public.is_store_member(id)
    or (
      deleted_at is null
      and is_active = true
      and is_verified = true
      and is_suspended = false
    )
  );

-- -----------------------------------------------------------------------------
-- protect_store_trust_columns — verified, suspended, store_type
-- Commission overrides live on store_commission_overrides (already staff-only).
-- -----------------------------------------------------------------------------

create or replace function public.protect_store_trust_columns()
returns trigger
language plpgsql
as $$
begin
  if public.is_service_role() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified is true and not public.is_staff() then
      raise exception 'stores.is_verified can only be set by staff'
        using errcode = '42501';
    end if;
    if new.is_suspended is true and not public.is_staff() then
      raise exception 'stores.is_suspended can only be set by staff'
        using errcode = '42501';
    end if;
    -- store_type on create is allowed for the founding vendor (signup chooses type).
    -- Subsequent changes require staff (re-verification).
  elsif not public.is_staff() then
    if new.is_verified is distinct from old.is_verified then
      raise exception 'stores.is_verified can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.is_suspended is distinct from old.is_suspended then
      raise exception 'stores.is_suspended can only be changed by staff'
        using errcode = '42501';
    end if;
    if new.store_type is distinct from old.store_type then
      raise exception 'stores.store_type can only be changed by staff (requires re-verification)'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.protect_store_trust_columns() is
  'Blocks non-staff changes to is_verified, is_suspended, and store_type (type change needs re-verification).';

-- -----------------------------------------------------------------------------
-- store_members hierarchy / last-owner guard
-- -----------------------------------------------------------------------------

create or replace function public.guard_store_members()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_staff boolean := public.is_service_role() or public.is_staff();
  v_actor public.store_member_role;
  v_store_id uuid;
  v_old_role public.store_member_role;
  v_new_role public.store_member_role;
  v_target_privileged boolean;
  v_removing boolean := false;
  v_other_owners int;
  v_owner_id uuid;
begin
  -- Seed / service_role bypasses hierarchy (JWT claim used by seed.sql).
  if public.is_service_role() then
    return coalesce(new, old);
  end if;

  v_store_id := coalesce(new.store_id, old.store_id);
  v_old_role := old.member_role;
  v_new_role := new.member_role;

  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Bootstrap: store owner row created by stores_insert_owner_member / sync.
  if tg_op = 'INSERT'
     and v_new_role = 'owner'
     and new.profile_id = v_uid then
    select s.owner_id into v_owner_id
    from public.stores s
    where s.id = v_store_id;
    if v_owner_id = v_uid then
      return new;
    end if;
  end if;

  select sm.member_role
    into v_actor
  from public.store_members sm
  where sm.store_id = v_store_id
    and sm.profile_id = v_uid
    and sm.deleted_at is null;

  if not v_staff and v_actor is null then
    raise exception 'not a store member' using errcode = '42501';
  end if;

  if not v_staff and v_actor not in ('owner', 'manager') then
    raise exception 'owner/manager only' using errcode = '42501';
  end if;

  -- Nobody may change their own member_role (including staff self-edits).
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

  -- Owner/manager rows: only store owner (or staff) may add/remove/change.
  if v_target_privileged and not v_staff and v_actor <> 'owner' then
    raise exception 'only store owner can manage owner/manager memberships'
      using errcode = '42501';
  end if;

  -- Managers may only touch staff/pharmacist (already enforced by privileged check).
  if not v_staff
     and v_actor = 'manager'
     and (
       coalesce(v_new_role, 'staff') not in ('staff', 'pharmacist')
       or coalesce(v_old_role, 'staff') not in ('staff', 'pharmacist')
     ) then
    raise exception 'managers may only add/remove staff and pharmacist'
      using errcode = '42501';
  end if;

  -- Last owner: block remove/demote when no other active owner remains.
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
    from public.store_members sm
    where sm.store_id = v_store_id
      and sm.member_role = 'owner'
      and sm.deleted_at is null
      and sm.id is distinct from old.id;

    if coalesce(v_other_owners, 0) < 1 then
      raise exception 'store must keep at least one owner'
        using errcode = 'P0001';
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

comment on function public.guard_store_members() is
  'Enforces store membership hierarchy, no self-role-change, and last-owner retention.';

drop trigger if exists store_members_guard on public.store_members;
create trigger store_members_guard
  before insert or update or delete on public.store_members
  for each row execute function public.guard_store_members();

revoke all on function public.guard_store_members() from public, anon, authenticated;
