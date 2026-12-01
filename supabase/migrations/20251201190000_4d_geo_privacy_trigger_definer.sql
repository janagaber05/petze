-- Phase 4d: customer inserts into stray_reports (and other geo-private tables)
-- must run the public_location jitter trigger. compute_public_location is
-- revoked from authenticated (privacy), so the trigger needs SECURITY DEFINER.

create or replace function public.set_geo_privacy_public_location()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_service_role() and not public.is_staff() then
      new.location_salt := random();
    elsif new.location_salt is null then
      new.location_salt := random();
    end if;
  elsif new.location_salt is distinct from old.location_salt
        and not public.is_service_role()
        and not public.is_staff() then
    raise exception '%.location_salt is private and cannot be changed', tg_table_name
      using errcode = '42501';
  end if;

  if new.location is null then
    new.public_location := null;
  else
    new.public_location := public.compute_public_location(new.location, new.location_salt);
  end if;

  return new;
end;
$$;

comment on function public.set_geo_privacy_public_location() is
  'SECURITY DEFINER: maintains public_location from private location + salt (300–700m jitter).';

-- Keep execute revoked from clients; only the trigger (definer) should call it.
revoke all on function public.set_geo_privacy_public_location() from public, anon, authenticated;
