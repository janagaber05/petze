-- Phase 4a: allow owners to read computed vaccination status via the view.
grant select on table public.pet_vaccinations_v to authenticated;
