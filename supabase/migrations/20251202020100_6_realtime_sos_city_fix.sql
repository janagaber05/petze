-- Phase 6: route city_id from exact location; list city topics in partner radius.

create or replace function public.stray_reports_assign_city()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.city_id is null then
    -- Prefer exact location for routing (jittered public_location can flip neighbor cities).
    new.city_id := public.nearest_city_id(
      coalesce(new.location, new.public_location)
    );
  end if;
  return new;
end;
$$;

create or replace function public.list_my_sos_city_topic_ids()
returns table (city_id uuid, partner_id uuid)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select distinct c.id as city_id, sp.id as partner_id
  from public.sos_partner_members m
  join public.sos_partners sp on sp.id = m.partner_id
  join public.cities c on c.is_active = true and c.location is not null
  where m.profile_id = auth.uid()
    and m.deleted_at is null
    and sp.deleted_at is null
    and sp.is_verified = true
    and sp.is_active = true
    and coalesce(sp.is_suspended, false) = false
    and (
      sp.city_id = c.id
      or (
        sp.location is not null
        and st_dwithin(
          sp.location,
          c.location,
          coalesce(sp.service_radius_m, 20000)
        )
      )
    );
$$;

revoke all on function public.list_my_sos_city_topic_ids() from public;
grant execute on function public.list_my_sos_city_topic_ids() to authenticated;

create or replace function public.broadcast_stray_report_safe()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, realtime
as $$
declare
  v_payload jsonb;
  v_row public.stray_reports%rowtype;
  v_city uuid;
begin
  v_row := coalesce(NEW, OLD);
  v_payload := jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'animal_type', v_row.animal_type,
    'public_location', case
      when v_row.public_location is null then null
      else jsonb_build_object(
        'type', 'Point',
        'coordinates', jsonb_build_array(
          ST_X(v_row.public_location::geometry),
          ST_Y(v_row.public_location::geometry)
        )
      )
    end,
    'created_at', v_row.created_at,
    'partner_id', v_row.partner_id
  );

  perform realtime.send(
    v_payload,
    TG_OP,
    'sos:reporter:' || v_row.reporter_id::text,
    true
  );

  if v_row.partner_id is not null then
    perform realtime.send(
      v_payload,
      TG_OP,
      'sos:' || v_row.partner_id::text,
      true
    );
  end if;

  if TG_OP = 'INSERT' and v_row.status = 'new' then
    v_city := coalesce(
      v_row.city_id,
      public.nearest_city_id(coalesce(v_row.location, v_row.public_location))
    );
    if v_city is not null then
      perform realtime.send(
        v_payload,
        TG_OP,
        'sos:city:' || v_city::text,
        true
      );
    end if;
  end if;

  perform realtime.send(
    v_payload,
    TG_OP,
    'sos:staff',
    true
  );

  return null;
end;
$$;
