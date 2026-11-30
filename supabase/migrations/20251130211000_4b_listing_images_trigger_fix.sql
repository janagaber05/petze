-- Phase 4b — listing_images AFTER trigger must UPDATE listings (status → pending)
-- when a live listing's images change. Column-level UPDATE grants omit updated_at,
-- so the invoker trigger failed with 42501 on every image insert.
-- Make it SECURITY DEFINER (same pattern as increment_listing_view) and drop the
-- manual updated_at write (listings_set_updated_at already covers real changes).

create or replace function public.listing_images_require_rereview()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing_id uuid;
begin
  if public.is_service_role() or public.is_staff() then
    return coalesce(new, old);
  end if;

  v_listing_id := coalesce(new.listing_id, old.listing_id);

  update public.listings
  set
    status = 'pending'::public.listing_status,
    published_at = null
  where id = v_listing_id
    and status = 'available'::public.listing_status
    and deleted_at is null;

  return coalesce(new, old);
end;
$$;

revoke all on function public.listing_images_require_rereview() from public;
