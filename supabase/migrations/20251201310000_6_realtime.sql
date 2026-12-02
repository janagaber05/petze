-- Phase 6: enable Supabase Realtime (postgres_changes) on selected tables only.
-- RLS applies to realtime for authenticated clients. Column grants on stray_reports
-- already exclude location / location_salt from SELECT.

alter table public.messages replica identity full;
alter table public.conversation_participants replica identity full;
alter table public.orders replica identity full;
alter table public.order_status_history replica identity full;
alter table public.delivery_tracking replica identity full;
alter table public.notifications replica identity full;
alter table public.stray_reports replica identity full;
alter table public.prescriptions replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'messages',
    'conversation_participants',
    'orders',
    'order_status_history',
    'delivery_tracking',
    'notifications',
    'stray_reports',
    'prescriptions'
  ]
  loop
    begin
      execute format(
        'alter publication supabase_realtime add table public.%I',
        t
      );
    exception
      when duplicate_object then
        null;
      when undefined_object then
        raise notice 'publication supabase_realtime missing — create it in dashboard';
    end;
  end loop;
end;
$$;

-- Confirm private geo columns stay non-selectable for authenticated (Realtime payload).
do $$
begin
  if has_column_privilege('authenticated', 'public.stray_reports', 'location', 'SELECT')
     or has_column_privilege('authenticated', 'public.stray_reports', 'location_salt', 'SELECT')
  then
    raise exception 'stray_reports.location/location_salt must not be SELECT-able by authenticated';
  end if;
end;
$$;
