-- Phase 4b — allow public browse of listing media/docs + kennel detail joins.
-- listing_images / listing_documents / kennel_parents / litters / kennel_breeds
-- had authenticated-only table grants; guests and buyer detail views need SELECT
-- on available listings' media and verified kennel children.

-- -----------------------------------------------------------------------------
-- Anon SELECT grants (RLS still filters)
-- -----------------------------------------------------------------------------

grant select on table public.listing_images to anon;
grant select on table public.listing_documents to anon;
grant select on table public.kennel_parents to anon;
grant select on table public.litters to anon;
grant select on table public.kennel_breeds to anon;

-- -----------------------------------------------------------------------------
-- listing_images: anon may read images for available (non-deleted) listings
-- -----------------------------------------------------------------------------

create policy listing_images_anon_select on public.listing_images
  for select to anon
  using (
    deleted_at is null
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.deleted_at is null
        and l.status = 'available'::public.listing_status
    )
  );

-- -----------------------------------------------------------------------------
-- listing_documents: buyers (and anon) may read docs for available listings;
-- sellers keep full access via listing_documents_owner.
-- -----------------------------------------------------------------------------

create policy listing_documents_public_select on public.listing_documents
  for select to anon, authenticated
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

-- -----------------------------------------------------------------------------
-- Linked pet vaccinations visible when the pet is on an available listing
-- -----------------------------------------------------------------------------

create policy pet_vaccinations_via_available_listing on public.pet_vaccinations
  for select to anon, authenticated
  using (
    deleted_at is null
    and exists (
      select 1 from public.listings l
      where l.pet_id = pet_vaccinations.pet_id
        and l.deleted_at is null
        and l.status = 'available'::public.listing_status
    )
  );

-- pet_vaccinations_v is security_invoker — grant already covers authenticated;
-- ensure anon can read the view too (policy above filters rows).
grant select on table public.pet_vaccinations_v to anon;
