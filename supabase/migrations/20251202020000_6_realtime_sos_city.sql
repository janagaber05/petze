-- Phase 6: SOS city live feed for nearby partners.
-- stray_reports.city_id + sos:city:<city_id> private broadcast on INSERT when status = new.

-- -----------------------------------------------------------------------------
-- 1. Schema: city_id on reports; optional service radius on partners
-- -----------------------------------------------------------------------------

alter table public.stray_reports
  add column if not exists city_id uuid references public.cities (id);

create index if not exists stray_reports_city_id_idx
  on public.stray_reports (city_id)
  where deleted_at is null;

alter table public.sos_partners
  add column if not exists service_radius_m double precision
    not null default 20000
    check (service_radius_m > 0 and service_radius_m <= 100000);

comment on column public.sos_partners.service_radius_m is
  'Meters from partner.location used for sos:city topic access when city_id differs.';

grant select (city_id) on table public.stray_reports to anon, authenticated;
grant insert (city_id) on table public.stray_reports to authenticated;
grant update (city_id) on table public.stray_reports to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Nearest city helper + BEFORE trigger (after public_location is set)
-- -----------------------------------------------------------------------------

create or replace function public.nearest_city_id(p_loc geography)
returns uuid
language sql
stable
security definer
set search_path = public, extensions
as $$
  select c.id
  from public.cities c
  where c.is_active = true
    and c.location is not null
    and p_loc is not null
  order by c.location <-> p_loc
  limit 1;
$$;

revoke all on function public.nearest_city_id(geography) from public;
grant execute on function public.nearest_city_id(geography) to authenticated;

create or replace function public.stray_reports_assign_city()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.city_id is null then
    -- Prefer exact location for routing (jittered public_location can flip to a neighbor city).
    -- Fall back to public_location when exact point is absent.
    new.city_id := public.nearest_city_id(
      coalesce(new.location, new.public_location)
    );
  end if;
  return new;
end;
$$;

-- Name sorts after stray_reports_set_public_location so jittered point exists first
drop trigger if exists stray_reports_zz_assign_city on public.stray_reports;
create trigger stray_reports_zz_assign_city
  before insert or update of location, location_salt, public_location, city_id
  on public.stray_reports
  for each row execute function public.stray_reports_assign_city();

-- Backfill existing rows
update public.stray_reports r
set city_id = public.nearest_city_id(coalesce(r.location, r.public_location))
where r.city_id is null
  and coalesce(r.location, r.public_location) is not null;

-- -----------------------------------------------------------------------------
-- 2b. Cities a partner member may subscribe to (home city + radius coverage)
-- -----------------------------------------------------------------------------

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

-- -----------------------------------------------------------------------------
-- 3. City access helper for realtime.messages RLS
-- -----------------------------------------------------------------------------

create or replace function public.can_access_sos_city_realtime(p_city_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    p_city_id is not null
    and (
      public.is_staff()
      or exists (
        select 1
        from public.sos_partner_members m
        join public.sos_partners sp on sp.id = m.partner_id
        left join public.cities c on c.id = p_city_id
        where m.profile_id = auth.uid()
          and m.deleted_at is null
          and sp.deleted_at is null
          and sp.is_verified = true
          and sp.is_active = true
          and coalesce(sp.is_suspended, false) = false
          and (
            sp.city_id = p_city_id
            or (
              sp.location is not null
              and c.location is not null
              and st_dwithin(
                sp.location,
                c.location,
                coalesce(sp.service_radius_m, 20000)
              )
            )
          )
      )
    );
$$;

revoke all on function public.can_access_sos_city_realtime(uuid) from public;
grant execute on function public.can_access_sos_city_realtime(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Update stray broadcast: city topic on INSERT while status = new
-- -----------------------------------------------------------------------------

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

  -- Nearby partners: new reports only, city topic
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

-- -----------------------------------------------------------------------------
-- 5. realtime.messages policy for sos:city:<city_id>
-- -----------------------------------------------------------------------------

drop policy if exists petze_rt_sos_city_select on realtime.messages;
create policy petze_rt_sos_city_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.can_access_sos_city_realtime(public.realtime_topic_uuid('sos:city:'))
  );
