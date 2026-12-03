-- Sound board: the admin console sends a sound cue to the stage display, and the stage laptop plays it through the
-- venue PA. One row per event holds the latest command; `seq` goes up by one for every command, so the display can
-- tell a new tap from a repeat delivery. The display reads this row with the public key (Realtime + a polling
-- fallback through the stage API), exactly like stage_state. Only the service role can write it.
-- The display also reports whether its sound is switched on, so the admin console can warn when it is not.

create table public.stage_sound (
  event_id uuid primary key references public.events(id),
  seq bigint not null default 1,
  action text not null check (action in ('play', 'stop', 'stop_all')),
  cue text,
  sent_at timestamptz not null default now(),
  check ((action = 'stop_all') = (cue is null))
);

create policy stage_sound_public_read on public.stage_sound for select to anon, authenticated using (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stage_sound') then
    alter publication supabase_realtime add table public.stage_sound;
  end if;
end $$;

alter table public.stage_heartbeat add column sound_on boolean not null default false;

-- p_action: 'play' or 'stop' a cue, or 'stop_all' (p_cue ignored). The cue list is fixed here and must match
-- SOUND_CUES in src/lib/sound-board.ts. Not audited: a sound tap changes nothing on screen and no record.
create function public.send_stage_sound(p_event uuid, p_action text, p_cue text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_cue text := case when p_action = 'stop_all' then null else p_cue end;
  v_seq bigint;
begin
  if p_action is null or p_action not in ('play', 'stop', 'stop_all') then
    return jsonb_build_object('status', 'INVALID_ACTION');
  end if;
  if p_action <> 'stop_all' and (v_cue is null or v_cue not in (
      'opening_cassette', 'opening_vhs_rewind', 'opening_crt_on',
      'bod_walk_up', 'bod_speech_bed', 'bod_walk_off',
      'mc_tape_stop', 'mc_pager', 'mc_static',
      'awards_bed', 'awards_drum_roll_long', 'awards_drum_roll_short', 'awards_reveal_stinger', 'awards_applause',
      'awards_confetti',
      'got_intro', 'got_outro',
      'closing_vhs_eject', 'closing_crt_off')) then
    return jsonb_build_object('status', 'INVALID_CUE');
  end if;
  if not exists (select 1 from public.events where id = p_event) then
    return jsonb_build_object('status', 'NO_EVENT');
  end if;
  insert into public.stage_sound as s (event_id, seq, action, cue, sent_at)
  values (p_event, 1, p_action, v_cue, now())
  on conflict (event_id) do update
    set seq = s.seq + 1, action = excluded.action, cue = excluded.cue, sent_at = excluded.sent_at
  returning seq into v_seq;
  return jsonb_build_object('status', 'OK', 'seq', v_seq);
end $$;

-- The latest command, with its age measured on the database clock (the display's clock may be off).
create function public.get_stage_sound(p_event uuid) returns jsonb
language sql stable security definer set search_path = public, extensions
as $$
  select coalesce(
    (select jsonb_build_object('seq', seq, 'action', action, 'cue', cue,
                               'age_ms', (extract(epoch from (now() - sent_at)) * 1000)::bigint)
       from public.stage_sound where event_id = p_event),
    jsonb_build_object('seq', 0, 'action', null, 'cue', null, 'age_ms', null))
$$;

-- Heartbeat with the display's sound switch. The one-argument version stays for a display still running the old
-- page, which cannot play the sound board, so it reports sound off.
create or replace function public.touch_stage_heartbeat(p_event uuid) returns void
language sql security definer set search_path = public, extensions
as $$
  insert into public.stage_heartbeat (event_id, seen_at, sound_on) values (p_event, now(), false)
  on conflict (event_id) do update set seen_at = now(), sound_on = false
$$;

create function public.touch_stage_heartbeat(p_event uuid, p_sound boolean) returns void
language sql security definer set search_path = public, extensions
as $$
  insert into public.stage_heartbeat (event_id, seen_at, sound_on) values (p_event, now(), coalesce(p_sound, false))
  on conflict (event_id) do update set seen_at = now(), sound_on = coalesce(p_sound, false)
$$;

create function public.stage_sound_status(p_event uuid) returns jsonb
language sql stable security definer set search_path = public, extensions
as $$
  select jsonb_build_object(
    'heartbeat_age', (select extract(epoch from (now() - seen_at))::int from public.stage_heartbeat where event_id = p_event),
    'sound_on', coalesce((select sound_on from public.stage_heartbeat where event_id = p_event), false),
    'last', public.get_stage_sound(p_event))
$$;

-- Same lockdown as before, plus read-only access to stage_sound for the display's public key.
create or replace function public.lock_down_public() returns void
language plpgsql
as $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
  grant select on table public.stage_state to anon, authenticated;
  grant select on table public.stage_sound to anon, authenticated;
  execute 'revoke execute on all functions in schema public from public, anon, authenticated';
  execute 'grant execute on all functions in schema public to service_role';
end $$;

select public.lock_down_public();
