-- Phase 5 fix: can_view_media requires key on entity; listing buyers for available docs.

alter table public.pet_documents
  add column if not exists file_key text;

alter table public.listing_documents
  add column if not exists file_key text;

alter table public.verification_documents
  add column if not exists file_key text;

create or replace function public.media_key_matches(
  p_key text,
  p_file_key text,
  p_file_url text
)
returns boolean
language sql
immutable
as $$
  select
    nullif(trim(coalesce(p_key, '')), '') is not null
    and (
      nullif(trim(coalesce(p_file_key, '')), '') is not distinct from nullif(trim(p_key), '')
      or nullif(trim(coalesce(p_file_url, '')), '') is not distinct from nullif(trim(p_key), '')
      or coalesce(p_file_url, '') like ('%' || p_key)
    );
$$;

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
  v_rx public.prescriptions%rowtype;
  v_doc public.pet_documents%rowtype;
  v_ldoc public.listing_documents%rowtype;
  v_listing public.listings%rowtype;
  v_owner uuid;
  v_ok boolean;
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

  -- Before a row exists (or without entity): only the uploader-prefix rule.
  if p_key like (p_kind || '/' || v_uid::text || '/%') then
    return true;
  end if;

  -- Public kinds: any authenticated user may resolve a signed URL if they know the key.
  if p_kind in (
    'avatar', 'pet_photo', 'listing_image', 'lost_found_photo', 'stray_photo',
    'review_photo', 'chat_photo', 'product_image', 'store_logo', 'store_cover',
    'provider_photo'
  ) then
    return true;
  end if;

  -- Private kinds beyond uploader prefix require entity + key stored on that entity.
  if p_entity_id is null then
    return false;
  end if;

  if p_kind = 'prescription' then
    select * into v_rx
    from public.prescriptions rx
    where rx.id = p_entity_id
      and rx.deleted_at is null;

    if not found then
      return false;
    end if;

    if not (p_key = any (v_rx.image_urls)) then
      return false;
    end if;

    if v_rx.customer_id is not distinct from v_uid then
      return true;
    end if;
    if public.is_store_member(v_rx.store_id) then
      return true;
    end if;
    return false;
  end if;

  if p_kind = 'pet_document' then
    select * into v_doc
    from public.pet_documents d
    where d.id = p_entity_id
      and d.deleted_at is null;

    if not found then
      return false;
    end if;

    if not public.media_key_matches(p_key, v_doc.file_key, v_doc.file_url) then
      return false;
    end if;

    select p.owner_id into v_owner
    from public.pets p
    where p.id = v_doc.pet_id
      and p.deleted_at is null;

    return v_owner is not distinct from v_uid;
  end if;

  if p_kind = 'listing_document' then
    select * into v_ldoc
    from public.listing_documents d
    where d.id = p_entity_id
      and d.deleted_at is null;

    if not found then
      return false;
    end if;

    if not public.media_key_matches(p_key, v_ldoc.file_key, v_ldoc.file_url) then
      return false;
    end if;

    select * into v_listing
    from public.listings l
    where l.id = v_ldoc.listing_id
      and l.deleted_at is null;

    if not found then
      return false;
    end if;

    -- Seller, or authenticated buyer when listing is available (4b).
    if v_listing.seller_profile_id is not distinct from v_uid then
      return true;
    end if;
    if v_listing.status = 'available'::public.listing_status then
      return true;
    end if;
    return false;
  end if;

  if p_kind = 'verification_document' then
    select exists (
      select 1
      from public.verification_documents vd
      join public.verification_applications va
        on va.id = vd.application_id
       and va.deleted_at is null
      where va.id = p_entity_id
        and vd.deleted_at is null
        and public.media_key_matches(p_key, vd.file_key, vd.file_url)
        and va.applicant_id is not distinct from v_uid
    ) into v_ok;
    return coalesce(v_ok, false);
  end if;

  return false;
end;
$$;

comment on function public.can_view_media(text, text, uuid) is
  'Private media: uploader prefix, or key stored on entity + RLS-aligned access.';

revoke all on function public.media_key_matches(text, text, text) from public;
grant execute on function public.media_key_matches(text, text, text) to authenticated;
