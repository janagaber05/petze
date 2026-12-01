-- Phase 5: media access helper for private R2 objects (Edge media-view-url).

create or replace function public.can_view_media(
  p_kind text,
  p_key text,
  p_entity_id uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_pet_id uuid;
  v_listing_id uuid;
  v_order_id uuid;
  v_store_id uuid;
  v_applicant uuid;
begin
  if v_uid is null then
    return false;
  end if;

  if p_kind is null or nullif(trim(p_key), '') is null then
    return false;
  end if;

  if public.is_staff() then
    return true;
  end if;

  -- Uploader always may view their own key: kind/userId/...
  if p_key like (p_kind || '/' || v_uid::text || '/%') then
    return true;
  end if;

  -- Public kinds: any authenticated user may resolve a signed URL if they know the key.
  -- (Objects are also served via public CDN; this is mainly for private kinds.)
  if p_kind in (
    'avatar', 'pet_photo', 'listing_image', 'lost_found_photo', 'stray_photo',
    'review_photo', 'chat_photo', 'product_image', 'store_logo', 'store_cover',
    'provider_photo'
  ) then
    return true;
  end if;

  if p_entity_id is null then
    return false;
  end if;

  if p_kind = 'prescription' then
    select rx.order_id into v_order_id
    from public.prescriptions rx
    where rx.id = p_entity_id and rx.deleted_at is null;

    if v_order_id is null then
      -- Allow entity_id = order_id before prescription row exists
      v_order_id := p_entity_id;
    end if;

    select o.customer_id, o.store_id into v_owner, v_store_id
    from public.orders o
    where o.id = v_order_id and o.deleted_at is null;

    if v_owner is not distinct from v_uid then
      return true;
    end if;
    if v_store_id is not null and public.is_store_member(v_store_id) then
      return true;
    end if;
    return false;
  end if;

  if p_kind = 'verification_document' then
    select va.applicant_id into v_applicant
    from public.verification_applications va
    where va.id = p_entity_id and va.deleted_at is null;
    return v_applicant is not distinct from v_uid;
  end if;

  if p_kind = 'pet_document' then
    select d.pet_id into v_pet_id
    from public.pet_documents d
    where d.id = p_entity_id and d.deleted_at is null;

    if v_pet_id is null then
      v_pet_id := p_entity_id; -- allow pet_id before document row
    end if;

    select p.owner_id into v_owner
    from public.pets p
    where p.id = v_pet_id and p.deleted_at is null;

    return v_owner is not distinct from v_uid;
  end if;

  if p_kind = 'listing_document' then
    select d.listing_id into v_listing_id
    from public.listing_documents d
    where d.id = p_entity_id and d.deleted_at is null;

    if v_listing_id is null then
      v_listing_id := p_entity_id;
    end if;

    select l.seller_profile_id into v_owner
    from public.listings l
    where l.id = v_listing_id and l.deleted_at is null;

    return v_owner is not distinct from v_uid;
  end if;

  return false;
end;
$$;

revoke all on function public.can_view_media(text, text, uuid) from public;
grant execute on function public.can_view_media(text, text, uuid) to authenticated;

comment on function public.can_view_media(text, text, uuid) is
  'RLS-aligned check for Edge media-view-url (private R2 objects).';
