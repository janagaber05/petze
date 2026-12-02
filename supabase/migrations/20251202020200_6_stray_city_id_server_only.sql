-- Phase 6 tiny fix: city_id always server-derived; revoke client write grants.

create or replace function public.stray_reports_assign_city()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Always derive from location; ignore any client-supplied city_id.
  new.city_id := public.nearest_city_id(
    coalesce(new.location, new.public_location)
  );
  return new;
end;
$$;

revoke insert (city_id) on table public.stray_reports from authenticated;
revoke update (city_id) on table public.stray_reports from authenticated;
