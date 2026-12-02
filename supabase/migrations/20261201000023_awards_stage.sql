-- Nourish Awards on the stage display (spec docs/2026-12-01-nourishfest-awards-stage-design.md §5).
-- The MC steps through standby → 7 awards (title, then REVEAL) → closing; each step shows one full-screen image.
-- stage_state is publicly readable, so before REVEAL its payload only ever carries the title image's key and object name.
-- The step keys and image keys must match src/lib/stage-awards.ts.

-- Where the images live: a public, read-only bucket (no policies, so only the service role can upload).
-- Object names carry a random suffix, so a winner image cannot be guessed before it is on screen.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stage-awards', 'stage-awards', true, 4194304, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- The current object for each of the 15 image keys (checked in set_award_image). No public read.
create table public.stage_award_images (
  event_id uuid references public.events(id),
  image_key text,
  object_name text not null,
  updated_at timestamptz default now(),
  updated_by text,
  primary key (event_id, image_key)
);

-- One row per award: the MC's note (winner names as said on stage) and when it was first revealed.
create table public.stage_award_notes (
  event_id uuid references public.events(id),
  award_key text,
  mc_note text check (length(mc_note) <= 2000),
  revealed_at timestamptz,
  primary key (event_id, award_key)
);

alter table public.stage_state drop constraint stage_state_phase_check;
alter table public.stage_state add constraint stage_state_phase_check
  check (phase in ('idle', 'intro', 'rolling', 'revealed', 'void', 'video', 'award'));

alter table public.rundown_segments drop constraint rundown_segments_kind_check;
alter table public.rundown_segments add constraint rundown_segments_kind_check
  check (kind in ('normal', 'door_prize', 'awards'));

-- admin_save_segment: same as 20261115000019_mc_admin.sql, with kind 'awards' accepted. Prizes stay door_prize only.
create or replace function public.admin_save_segment(p_event uuid, p_id uuid, p_data jsonb, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  s public.rundown_segments%rowtype;
  e public.events%rowtype;
  v_title text;
  v_start timestamptz;
  v_dur int;
  v_sort int;
  v_pic text;
  v_script text;
  v_kind text;
  v_prizes uuid[];
  v_taken text;
begin
  if jsonb_typeof(p_data) is distinct from 'object' then
    return jsonb_build_object('status', 'INVALID');
  end if;
  select * into e from public.events where id = p_event;
  if not found then
    return jsonb_build_object('status', 'NOT_FOUND');
  end if;

  if jsonb_exists(p_data, 'title') then
    v_title := nullif(trim(coalesce(p_data ->> 'title', '')), '');
    if v_title is null or length(v_title) > 80 then
      return jsonb_build_object('status', 'INVALID');
    end if;
  end if;
  if jsonb_exists(p_data, 'planned_time') then
    if coalesce(p_data ->> 'planned_time', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      return jsonb_build_object('status', 'INVALID');
    end if;
    v_start := ((e.event_date::text || ' ' || (p_data ->> 'planned_time'))::timestamp at time zone 'Asia/Makassar');
  end if;
  if jsonb_exists(p_data, 'duration_min') then
    if coalesce(p_data ->> 'duration_min', '') !~ '^[0-9]{1,3}$' or (p_data ->> 'duration_min')::int not between 1 and 600 then
      return jsonb_build_object('status', 'INVALID');
    end if;
    v_dur := (p_data ->> 'duration_min')::int;
  end if;
  if jsonb_exists(p_data, 'sort_order') then
    if coalesce(p_data ->> 'sort_order', '') !~ '^[0-9]{1,6}$' then
      return jsonb_build_object('status', 'INVALID');
    end if;
    v_sort := (p_data ->> 'sort_order')::int;
  end if;
  if jsonb_exists(p_data, 'pic') then
    v_pic := nullif(trim(coalesce(p_data ->> 'pic', '')), '');
    if length(coalesce(v_pic, '')) > 80 then
      return jsonb_build_object('status', 'INVALID');
    end if;
  end if;
  if jsonb_exists(p_data, 'script') then
    v_script := nullif(trim(coalesce(p_data ->> 'script', '')), '');
    if length(coalesce(v_script, '')) > 4000 then
      return jsonb_build_object('status', 'INVALID');
    end if;
  end if;
  if jsonb_exists(p_data, 'kind') then
    v_kind := p_data ->> 'kind';
    if v_kind is null or v_kind not in ('normal', 'door_prize', 'awards') then
      return jsonb_build_object('status', 'INVALID');
    end if;
  end if;
  if jsonb_exists(p_data, 'prize_ids') then
    if jsonb_typeof(p_data -> 'prize_ids') is distinct from 'array'
       or exists (select 1 from jsonb_array_elements(p_data -> 'prize_ids') x
                   where jsonb_typeof(x) <> 'string'
                      or (x #>> '{}') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
      return jsonb_build_object('status', 'INVALID');
    end if;
    select coalesce(array_agg(distinct (x #>> '{}')::uuid), '{}') into v_prizes
      from jsonb_array_elements(p_data -> 'prize_ids') x;
    if (select count(*) from public.prizes where event_id = p_event and id = any (v_prizes)) <> cardinality(v_prizes) then
      return jsonb_build_object('status', 'INVALID');
    end if;
  end if;

  if p_id is null then
    if v_title is null or v_start is null or v_dur is null then
      return jsonb_build_object('status', 'INVALID');
    end if;
    if cardinality(coalesce(v_prizes, '{}')) > 0 and coalesce(v_kind, 'normal') <> 'door_prize' then
      return jsonb_build_object('status', 'INVALID');
    end if;
    select sp_name into v_taken from (
      select p.name as sp_name from public.segment_prizes sp join public.prizes p on p.id = sp.prize_id
       where sp.prize_id = any (coalesce(v_prizes, '{}')) limit 1) t;
    if v_taken is not null then
      return jsonb_build_object('status', 'PRIZE_TAKEN', 'prize', v_taken);
    end if;
    insert into public.rundown_segments (event_id, sort_order, title, planned_start, duration_min, pic, script, kind)
    values (p_event,
            coalesce(v_sort, (select coalesce(max(sort_order), 0) + 10 from public.rundown_segments where event_id = p_event)),
            v_title, v_start, v_dur, v_pic, v_script, coalesce(v_kind, 'normal'))
    returning * into s;
    insert into public.segment_prizes (prize_id, segment_id, event_id)
    select unnest(coalesce(v_prizes, '{}')), s.id, p_event;
    perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'segment_created', 'segment', s.id::text,
                         jsonb_build_object('title', s.title));
    return jsonb_build_object('status', 'OK', 'id', s.id);
  end if;

  select * into s from public.rundown_segments where id = p_id and event_id = p_event for update;
  if not found then
    return jsonb_build_object('status', 'NOT_FOUND');
  end if;
  if exists (select 1 from public.rundown_runs r where r.segment_id = s.id and r.ended_at is not null)
     and not exists (select 1 from public.rundown_runs r where r.segment_id = s.id and r.ended_at is null) then
    return jsonb_build_object('status', 'LOCKED');
  end if;
  if coalesce(v_kind, s.kind) <> 'door_prize' and cardinality(coalesce(v_prizes, '{}')) > 0 then
    return jsonb_build_object('status', 'INVALID');
  end if;
  select sp_name into v_taken from (
    select p.name as sp_name from public.segment_prizes sp join public.prizes p on p.id = sp.prize_id
     where sp.prize_id = any (coalesce(v_prizes, '{}')) and sp.segment_id <> s.id limit 1) t;
  if v_taken is not null then
    return jsonb_build_object('status', 'PRIZE_TAKEN', 'prize', v_taken);
  end if;

  update public.rundown_segments set
    title         = coalesce(v_title, title),
    planned_start = coalesce(v_start, planned_start),
    duration_min  = coalesce(v_dur, duration_min),
    sort_order    = coalesce(v_sort, sort_order),
    pic           = case when jsonb_exists(p_data, 'pic') then v_pic else pic end,
    script        = case when jsonb_exists(p_data, 'script') then v_script else script end,
    kind          = coalesce(v_kind, kind),
    updated_at    = now()
   where id = s.id;
  if coalesce(v_kind, s.kind) <> 'door_prize' then
    delete from public.segment_prizes where segment_id = s.id;
  elsif v_prizes is not null then
    delete from public.segment_prizes where segment_id = s.id;
    insert into public.segment_prizes (prize_id, segment_id, event_id) select unnest(v_prizes), s.id, p_event;
  end if;
  perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'segment_updated', 'segment', s.id::text,
                       jsonb_build_object('fields', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(p_data) k)));
  return jsonb_build_object('status', 'OK', 'id', s.id);
end $$;

-- Shows a step of the awards (p_reveal false: its title; true: its winner), or clears the awards (p_key null).
-- p_from is the {award, revealed} the caller believes is on screen (null = not on the awards); if the stage has moved on,
-- nothing changes and ALREADY_MOVED comes back with the current stage, so two phones or a retried tap never skip an award.
-- The payload is built here from stored rows; it names the one image to show and never the winner image before REVEAL.
create function public.set_stage_award(p_event uuid, p_key text, p_reveal boolean, p_from jsonb, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_steps text[] := array['standby', 'mvp', 'social_butterfly', 'nourish_heart', 'unsung_hero', 'breakthrough', 'google_review', 'beoty', 'closing'];
  v_phase text;
  v_payload jsonb;
  v_cur jsonb;
  v_from jsonb;
  v_reveal boolean := coalesce(p_reveal, false);
  v_image_key text;
  v_image text;
  v_new jsonb;
begin
  -- Same lock as the draw and video functions, so an award, a draw and a video cannot race each other.
  perform pg_advisory_xact_lock(hashtextextended('draw:' || p_event::text, 0));
  select phase, payload into v_phase, v_payload from public.stage_state where event_id = p_event;
  if v_phase = 'award' then
    v_cur := jsonb_build_object('award', v_payload -> 'award', 'revealed', v_payload -> 'revealed');
  end if;
  if p_from is not null and jsonb_typeof(p_from) <> 'null' then
    v_from := jsonb_build_object('award', p_from -> 'award', 'revealed', p_from -> 'revealed');
  end if;
  if v_from is distinct from v_cur then
    return jsonb_build_object('status', 'ALREADY_MOVED', 'stage', v_cur);
  end if;

  if p_key is null then
    if v_phase is distinct from 'award' then
      return jsonb_build_object('status', 'NOT_SHOWING', 'stage', v_cur);
    end if;
    perform public.stage_write(p_event, 'idle', '{}'::jsonb);
    perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'stage_award_clear', 'stage', p_event::text,
                         jsonb_build_object('award', v_cur ->> 'award'));
    return jsonb_build_object('status', 'OK', 'stage', null);
  end if;
  if not (p_key = any (v_steps)) then
    return jsonb_build_object('status', 'INVALID_AWARD', 'stage', v_cur);
  end if;
  if exists (select 1 from public.draws where event_id = p_event and status = 'drawn') then
    return jsonb_build_object('status', 'DRAW_IN_PROGRESS', 'stage', v_cur);
  end if;

  if v_reveal then
    -- Only the award whose title is on screen; standby and closing have no winner.
    if p_key in ('standby', 'closing')
       or v_cur is distinct from jsonb_build_object('award', p_key, 'revealed', false) then
      return jsonb_build_object('status', 'NOT_ON_TITLE', 'stage', v_cur);
    end if;
    v_image_key := p_key || '-winner';
    select object_name into v_image from public.stage_award_images where event_id = p_event and image_key = v_image_key;
  else
    if p_key not in ('standby', 'closing') then
      v_image_key := p_key || '-title';
      select object_name into v_image from public.stage_award_images where event_id = p_event and image_key = v_image_key;
    end if;
    if v_image is null then
      v_image_key := 'awards-title';
      select object_name into v_image from public.stage_award_images where event_id = p_event and image_key = v_image_key;
    end if;
  end if;
  if v_image is null then
    return jsonb_build_object('status', 'IMAGE_MISSING', 'stage', v_cur);
  end if;

  if v_reveal then
    insert into public.stage_award_notes (event_id, award_key, revealed_at) values (p_event, p_key, now())
    on conflict (event_id, award_key) do update
      set revealed_at = coalesce(public.stage_award_notes.revealed_at, excluded.revealed_at);
  end if;
  perform public.stage_write(p_event, 'award', jsonb_build_object(
    'award', p_key, 'revealed', v_reveal, 'image_key', v_image_key, 'image', v_image));
  perform public.audit(p_event, public.actor_type_of(p_actor), p_actor,
                       case when v_reveal then 'stage_award_reveal' else 'stage_award' end, 'stage', p_event::text,
                       jsonb_build_object('award', p_key));
  v_new := jsonb_build_object('award', p_key, 'revealed', v_reveal);
  return jsonb_build_object('status', 'OK', 'stage', v_new);
end $$;

-- Stores the object now holding one of the 15 images and returns the one it replaced (the caller deletes it from Storage).
-- If that image is on screen, the stage switches to the new object straight away; so does an award's title that was
-- standing in as the awards title while it had no image of its own.
create function public.set_award_image(p_event uuid, p_image_key text, p_object text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_steps text[] := array['standby', 'mvp', 'social_butterfly', 'nourish_heart', 'unsung_hero', 'breakthrough', 'google_review', 'beoty', 'closing'];
  v_awards text[] := v_steps[2:8];
  v_old text;
  v_phase text;
  v_payload jsonb;
begin
  if p_image_key is null
     or not (p_image_key = 'awards-title'
             or (p_image_key ~ '-(title|winner)$' and regexp_replace(p_image_key, '-(title|winner)$', '') = any (v_awards)))
     or nullif(trim(coalesce(p_object, '')), '') is null then
    return jsonb_build_object('status', 'INVALID_IMAGE');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('draw:' || p_event::text, 0));
  select object_name into v_old from public.stage_award_images where event_id = p_event and image_key = p_image_key;
  insert into public.stage_award_images (event_id, image_key, object_name, updated_at, updated_by)
  values (p_event, p_image_key, p_object, now(), p_actor)
  on conflict (event_id, image_key) do update
    set object_name = excluded.object_name, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  select phase, payload into v_phase, v_payload from public.stage_state where event_id = p_event;
  if v_phase = 'award' and v_payload ->> 'image_key' = p_image_key then
    perform public.stage_write(p_event, 'award', v_payload || jsonb_build_object('image', p_object));
  elsif v_phase = 'award'
        and p_image_key <> 'awards-title'
        and p_image_key ~ '-title$'
        and v_payload ->> 'award' = regexp_replace(p_image_key, '-title$', '')
        and v_payload -> 'revealed' = 'false'::jsonb
        and v_payload ->> 'image_key' = 'awards-title' then
    -- The award's title was missing when it came on screen and the awards title stood in: swap in the real title.
    -- Title keys only, so a winner image can never reach the public payload this way.
    perform public.stage_write(p_event, 'award', v_payload || jsonb_build_object('image_key', p_image_key, 'image', p_object));
  end if;
  perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'award_image', 'stage_award_image', p_image_key,
                       jsonb_build_object('image_key', p_image_key, 'object', p_object));
  return jsonb_build_object('status', 'OK', 'old_object', v_old);
end $$;

-- The MC's note for one award (winner names as said on stage, pronunciation). Blank clears it.
create function public.set_award_note(p_event uuid, p_award text, p_note text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if p_award is null
     or p_award not in ('mvp', 'social_butterfly', 'nourish_heart', 'unsung_hero', 'breakthrough', 'google_review', 'beoty') then
    return jsonb_build_object('status', 'INVALID_AWARD');
  end if;
  if length(coalesce(v_note, '')) > 2000 then
    return jsonb_build_object('status', 'INVALID');
  end if;
  insert into public.stage_award_notes (event_id, award_key, mc_note) values (p_event, p_award, v_note)
  on conflict (event_id, award_key) do update set mc_note = excluded.mc_note;
  perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'award_note', 'stage_award_note', p_award,
                       jsonb_build_object('award', p_award));
  return jsonb_build_object('status', 'OK');
end $$;

-- Everything the admin page and the MC tab need: stored images, notes and reveal marks, and the step on screen.
create function public.award_state(p_event uuid) returns jsonb
language sql stable security definer set search_path = public, extensions
as $$
  select jsonb_build_object(
    'images', (select coalesce(jsonb_agg(jsonb_build_object('key', i.image_key, 'object_name', i.object_name, 'updated_at', i.updated_at)
                                         order by i.image_key), '[]'::jsonb)
                 from public.stage_award_images i where i.event_id = p_event),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('award', n.award_key, 'mc_note', n.mc_note, 'revealed_at', n.revealed_at)
                                        order by n.award_key), '[]'::jsonb)
                from public.stage_award_notes n where n.event_id = p_event),
    'stage', (select jsonb_build_object('award', s.payload -> 'award', 'revealed', s.payload -> 'revealed')
                from public.stage_state s where s.event_id = p_event and s.phase = 'award'))
$$;

-- Rehearsal reset: same as 20261115000019_mc_admin.sql, and the reveal marks clear. Award images and notes stay.
create or replace function public.reset_rehearsal_data(p_event uuid, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if not exists (select 1 from public.events where id = p_event and mode = 'rehearsal') then
    return jsonb_build_object('status', 'NOT_REHEARSAL');
  end if;
  delete from public.rundown_runs where event_id = p_event;
  delete from public.draws where event_id = p_event;
  delete from public.merchandise_redemptions where event_id = p_event;
  delete from public.beverage_redemptions where event_id = p_event;
  delete from public.check_ins where event_id = p_event;
  delete from public.attempt_log where event_id = p_event;
  delete from public.auth_attempts where true; -- PostgREST safeupdate needs a WHERE
  delete from public.stage_heartbeat where event_id = p_event;
  delete from public.audit_log where event_id = p_event;
  update public.stage_award_notes set revealed_at = null where event_id = p_event;
  update public.stage_state
     set rev = rev + 1, phase = 'idle', payload = '{}'::jsonb, updated_at = now()
   where event_id = p_event;
  update public.events set next_prize_number = 1 where id = p_event;
  perform public.audit(p_event, 'admin', p_actor, 'rehearsal_reset', 'event', p_event::text, '{}'::jsonb);
  return jsonb_build_object('status', 'OK');
end $$;

-- Go live: same as 20261101000006_admin_functions.sql, the reveal marks from the rehearsal clear and an award on screen returns to idle. Images and notes stay.
create or replace function public.go_live(p_event uuid, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
begin
  update public.events set mode = 'live' where id = p_event and mode = 'rehearsal';
  if not found then
    return jsonb_build_object('status', 'NOT_REHEARSAL');
  end if;
  update public.stage_award_notes set revealed_at = null where event_id = p_event;
  -- A rehearsal image must not stay on the wall at go-live; a playing video is left alone.
  if exists (select 1 from public.stage_state where event_id = p_event and phase = 'award') then
    perform public.stage_write(p_event, 'idle', '{}'::jsonb);
  end if;
  perform public.audit(p_event, 'admin', p_actor, 'go_live', 'event', p_event::text, '{}'::jsonb);
  return jsonb_build_object('status', 'OK');
end $$;

select public.lock_down_public();
