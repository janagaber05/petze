-- Drop ambiguous 3-arg media_key_matches; keep exact 4-arg (defaulted) only.

drop function if exists public.media_key_matches(text, text, text);

-- Ensure 4-arg form exists (from 20251201300000) and is executable.
grant execute on function public.media_key_matches(text, text, text, text) to authenticated;
