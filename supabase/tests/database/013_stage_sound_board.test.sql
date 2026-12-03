-- pgTAP: admin sound board (send_stage_sound, get_stage_sound, heartbeat sound switch). Run with `supabase test db`.
begin;
select plan(30);

insert into public.events (id, name, event_date, mode, doors_at)
values ('00000000-0000-0000-0000-0000000000ee', 'T', '2026-12-08', 'rehearsal', now() + interval '30 days');

-- nothing sent yet
select is(public.get_stage_sound('00000000-0000-0000-0000-0000000000ee') ->> 'seq', '0', 'no command yet: seq 0');
select is(public.get_stage_sound('00000000-0000-0000-0000-0000000000ee') ->> 'action', null, 'no command yet: no action');

-- refusals
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', 'karaoke', 'a@x') ->> 'status', 'INVALID_CUE', 'unknown cue refused');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', null, 'a@x') ->> 'status', 'INVALID_CUE', 'play needs a cue');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'stop', null, 'a@x') ->> 'status', 'INVALID_CUE', 'stop needs a cue');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'blast', 'mc_pager', 'a@x') ->> 'status', 'INVALID_ACTION', 'unknown action refused');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', null, 'mc_pager', 'a@x') ->> 'status', 'INVALID_ACTION', 'null action refused');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000aa', 'play', 'mc_pager', 'a@x') ->> 'status', 'NO_EVENT', 'unknown event refused');
select is((select count(*)::int from public.stage_sound), 0, 'refusals write nothing');

-- play, repeat, stop, stop all
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', 'bod_walk_up', 'a@x') ->> 'seq', '1', 'first command is seq 1');
select is((select action || ':' || cue from public.stage_sound), 'play:bod_walk_up', 'row holds the command');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', 'bod_walk_up', 'a@x') ->> 'seq', '2', 'same cue again is a new command');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', 'awards_bed', 'a@x') ->> 'status', 'OK', 'play a loop');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'stop', 'awards_bed', 'a@x') ->> 'status', 'OK', 'stop a loop');
select is((select action || ':' || cue from public.stage_sound), 'stop:awards_bed', 'stop recorded');
select is(public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'stop_all', 'got_intro', 'a@x') ->> 'seq', '5', 'stop all');
select is((select cue from public.stage_sound), null, 'stop all ignores the cue');
select is((select count(*)::int from public.stage_sound), 1, 'one row per event');

-- every cue in the app list is accepted
select is(
  (select count(*)::int from unnest(array[
    'opening_cassette', 'opening_vhs_rewind', 'opening_crt_on', 'bod_walk_up', 'bod_speech_bed', 'bod_walk_off',
    'mc_tape_stop', 'mc_pager', 'mc_static', 'awards_bed', 'awards_drum_roll_long', 'awards_drum_roll_short',
    'awards_reveal_stinger', 'awards_applause', 'awards_confetti', 'got_intro', 'got_outro', 'closing_vhs_eject',
    'closing_crt_off']) c
   where public.send_stage_sound('00000000-0000-0000-0000-0000000000ee', 'play', c, 'a@x') ->> 'status' = 'OK'),
  19, 'all 19 cues accepted');

-- reading it back
select is(public.get_stage_sound('00000000-0000-0000-0000-0000000000ee') ->> 'seq', '24', 'seq counts every command');
select is(public.get_stage_sound('00000000-0000-0000-0000-0000000000ee') ->> 'cue', 'closing_crt_off', 'latest cue');
select ok((public.get_stage_sound('00000000-0000-0000-0000-0000000000ee') ->> 'age_ms')::bigint between 0 and 60000, 'age in ms from the database clock');

-- heartbeat sound switch; the old one-argument heartbeat still works and turns the flag off
select is(public.stage_sound_status('00000000-0000-0000-0000-0000000000ee') ->> 'sound_on', 'false', 'no heartbeat: sound off');
select public.touch_stage_heartbeat('00000000-0000-0000-0000-0000000000ee', true);
select is(public.stage_sound_status('00000000-0000-0000-0000-0000000000ee') ->> 'sound_on', 'true', 'display reports sound on');
select is((public.stage_sound_status('00000000-0000-0000-0000-0000000000ee') ->> 'heartbeat_age')::int, 0, 'heartbeat fresh');
select public.touch_stage_heartbeat('00000000-0000-0000-0000-0000000000ee');
select is(public.stage_sound_status('00000000-0000-0000-0000-0000000000ee') ->> 'sound_on', 'false', 'old heartbeat: sound off');
select is(public.stage_sound_status('00000000-0000-0000-0000-0000000000ee') -> 'last' ->> 'seq', '24', 'status includes the last command');

-- access: the display's public key can read the row but not write it or call the functions
select ok(has_table_privilege('anon', 'public.stage_sound', 'select'), 'anon can read stage_sound');
select ok(not has_table_privilege('anon', 'public.stage_sound', 'insert,update,delete'), 'anon cannot write stage_sound');
select ok(not has_function_privilege('anon', 'public.send_stage_sound(uuid, text, text, text)', 'execute'), 'anon cannot send a sound');

select * from finish();
rollback;
