-- Phase 6 fix: private broadcast for sensitive tables; RLS on realtime.messages.
-- Do NOT enable RLS on realtime.messages (already on). Do NOT create objects in realtime schema.

-- -----------------------------------------------------------------------------
-- 1. Drop sensitive tables from supabase_realtime; reset replica identity
-- -----------------------------------------------------------------------------

do $$
begin
  begin
    alter publication supabase_realtime drop table public.stray_reports;
  exception when undefined_object then null;
  end;
  begin
    alter publication supabase_realtime drop table public.prescriptions;
  exception when undefined_object then null;
  end;
  begin
    alter publication supabase_realtime drop table public.delivery_tracking;
  exception when undefined_object then null;
  end;
end;
$$;

alter table public.stray_reports replica identity default;
alter table public.prescriptions replica identity default;
alter table public.delivery_tracking replica identity default;

-- -----------------------------------------------------------------------------
-- 2. Topic UUID helpers (for realtime.messages RLS)
-- -----------------------------------------------------------------------------

create or replace function public.realtime_topic_uuid(p_prefix text)
returns uuid
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  t text := realtime.topic();
  rest text;
begin
  if t is null or p_prefix is null or t not like (p_prefix || '%') then
    return null;
  end if;
  rest := substr(t, length(p_prefix) + 1);
  begin
    return rest::uuid;
  exception
    when others then
      return null;
  end;
end;
$$;

revoke all on function public.realtime_topic_uuid(text) from public;
grant execute on function public.realtime_topic_uuid(text) to authenticated;

create or replace function public.can_access_order_realtime(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    p_order_id is not null
    and (
      public.is_staff()
      or exists (
        select 1 from public.orders o
        where o.id = p_order_id
          and o.deleted_at is null
          and (
            o.customer_id = auth.uid()
            or public.is_store_member(o.store_id)
          )
      )
    );
$$;

revoke all on function public.can_access_order_realtime(uuid) from public;
grant execute on function public.can_access_order_realtime(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Broadcast triggers (explicit allow-listed fields only)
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

  -- Reporter channel (payload never includes reporter_id / location / location_salt)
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

  -- Staff/admin panel (unassigned + all updates)
  perform realtime.send(
    v_payload,
    TG_OP,
    'sos:staff',
    true
  );

  return null;
end;
$$;

drop trigger if exists stray_reports_broadcast_safe on public.stray_reports;
create trigger stray_reports_broadcast_safe
  after insert or update on public.stray_reports
  for each row execute function public.broadcast_stray_report_safe();

create or replace function public.broadcast_prescription_safe()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, realtime
as $$
declare
  v_payload jsonb;
  v_row public.prescriptions%rowtype;
begin
  v_row := coalesce(NEW, OLD);
  v_payload := jsonb_build_object(
    'id', v_row.id,
    'order_id', v_row.order_id,
    'store_id', v_row.store_id,
    'status', v_row.status,
    'reviewed_at', v_row.reviewed_at
  );

  perform realtime.send(
    v_payload,
    TG_OP,
    'rx:' || v_row.store_id::text,
    true
  );

  if v_row.order_id is not null then
    perform realtime.send(
      v_payload,
      TG_OP,
      'order:' || v_row.order_id::text,
      true
    );
  end if;

  return null;
end;
$$;

drop trigger if exists prescriptions_broadcast_safe on public.prescriptions;
create trigger prescriptions_broadcast_safe
  after insert or update on public.prescriptions
  for each row execute function public.broadcast_prescription_safe();

create or replace function public.broadcast_delivery_tracking_safe()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, realtime
as $$
declare
  v_payload jsonb;
  v_row public.delivery_tracking%rowtype;
begin
  v_row := coalesce(NEW, OLD);
  v_payload := jsonb_build_object(
    'order_id', v_row.order_id,
    'rider_name', v_row.rider_name,
    'eta_minutes', v_row.eta_minutes,
    'status_note', v_row.status_note,
    'rider_point', case
      when v_row.location is null then null
      else jsonb_build_object(
        'type', 'Point',
        'coordinates', jsonb_build_array(
          ST_X(v_row.location::geometry),
          ST_Y(v_row.location::geometry)
        )
      )
    end,
    'updated_at', v_row.updated_at
  );

  perform realtime.send(
    v_payload,
    TG_OP,
    'order:' || v_row.order_id::text,
    true
  );

  return null;
end;
$$;

drop trigger if exists delivery_tracking_broadcast_safe on public.delivery_tracking;
create trigger delivery_tracking_broadcast_safe
  after insert or update on public.delivery_tracking
  for each row execute function public.broadcast_delivery_tracking_safe();

revoke all on function public.broadcast_stray_report_safe() from public;
revoke all on function public.broadcast_prescription_safe() from public;
revoke all on function public.broadcast_delivery_tracking_safe() from public;

-- -----------------------------------------------------------------------------
-- 4. Private channel RLS on realtime.messages
-- Topics: chat:<id>, order:<id>, sos:<partner_id>, sos:reporter:<uid>, sos:staff, rx:<store_id>
-- -----------------------------------------------------------------------------

drop policy if exists petze_rt_chat_select on realtime.messages;
drop policy if exists petze_rt_chat_insert on realtime.messages;
drop policy if exists petze_rt_order_select on realtime.messages;
drop policy if exists petze_rt_sos_partner_select on realtime.messages;
drop policy if exists petze_rt_sos_reporter_select on realtime.messages;
drop policy if exists petze_rt_sos_staff_select on realtime.messages;
drop policy if exists petze_rt_rx_select on realtime.messages;

create policy petze_rt_chat_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.is_conversation_participant(public.realtime_topic_uuid('chat:'))
  );

-- Typing / client broadcasts on chat topics only
create policy petze_rt_chat_insert on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and public.is_conversation_participant(public.realtime_topic_uuid('chat:'))
  );

create policy petze_rt_order_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.can_access_order_realtime(public.realtime_topic_uuid('order:'))
  );

create policy petze_rt_sos_partner_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.is_sos_partner_member(public.realtime_topic_uuid('sos:'))
  );

create policy petze_rt_sos_reporter_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.realtime_topic_uuid('sos:reporter:') is not distinct from auth.uid()
  );

create policy petze_rt_sos_staff_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() = 'sos:staff'
    and public.is_staff()
  );

create policy petze_rt_rx_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and public.is_store_member(public.realtime_topic_uuid('rx:'))
  );
