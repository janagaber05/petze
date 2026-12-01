-- Phase 5 cleanup: media_key_matches exact match only (no LIKE).

create or replace function public.media_key_matches(
  p_key text,
  p_file_key text,
  p_file_url text,
  p_public_base text default null
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_key text := nullif(trim(coalesce(p_key, '')), '');
  v_file_key text := nullif(trim(coalesce(p_file_key, '')), '');
  v_file_url text := nullif(trim(coalesce(p_file_url, '')), '');
  v_base text := nullif(
    trim(coalesce(
      nullif(trim(coalesce(p_public_base, '')), ''),
      current_setting('petze.r2_public_base', true),
      ''
    )),
    ''
  );
begin
  if v_key is null then
    return false;
  end if;

  if v_file_key is not distinct from v_key then
    return true;
  end if;

  if v_file_url is not distinct from v_key then
    return true;
  end if;

  -- Public CDN URL for this key (exact), when base is known.
  if v_base is not null and v_file_url is not distinct from (rtrim(v_base, '/') || '/' || v_key) then
    return true;
  end if;

  return false;
end;
$$;

comment on function public.media_key_matches(text, text, text, text) is
  'Exact match: file_key = key, file_url = key, or file_url = publicBase/key. No LIKE.';
