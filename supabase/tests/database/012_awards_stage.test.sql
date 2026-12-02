-- pgTAP: the Nourish Awards on the stage display (set_stage_award, set_award_image, set_award_note, award_state).
-- Run with `supabase test db`.
begin;
select plan(82);

insert into public.events (id, name, event_date, mode, doors_at)
values ('00000000-0000-0000-0000-0000000000ed', 'T', '2026-12-08', 'rehearsal', now() + interval '30 days');
insert into public.guests (id, event_id, employee_id, full_name, outlet) values
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000ed', 'E1', 'Ayu', 'A');
insert into public.check_ins (event_id, guest_id, method, prize_number) values
  ('00000000-0000-0000-0000-0000000000ed', '00000000-0000-0000-0000-000000000012', 'scan', 1);
insert into public.prizes (id, event_id, name, sort_order) values
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000ed', 'Voucher', 10);

create temp table saved (k text primary key, v bigint);

-- nothing uploaded yet
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'standby', false, null, 'mc') ->> 'status',
          'IMAGE_MISSING', 'standby needs the awards title image');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'idle', 'stage stays idle');

-- images
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'awards-title', 'awards-title-aaaa1111.png', 'admin') ->> 'status',
          'OK', 'awards-title stored');
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'mvp-title', 'mvp-title-bbbb2222.png', 'admin'),
          '{"status":"OK","old_object":null}'::jsonb, 'first upload has no old object');
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'mvp-winner', 'mvp-winner-cccc3333.png', 'admin') ->> 'status',
          'OK', 'mvp-winner stored');
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'nope-title', 'x.png', 'admin') ->> 'status',
          'INVALID_IMAGE', 'unknown award image refused');
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'awards-winner', 'x.png', 'admin') ->> 'status',
          'INVALID_IMAGE', 'awards-winner is not one of the 15 keys');
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'standby-title', 'x.png', 'admin') ->> 'status',
          'INVALID_IMAGE', 'standby has no image of its own');
select is((select count(*)::int from public.stage_award_images where event_id = '00000000-0000-0000-0000-0000000000ed'), 3,
          'only the valid images are stored');

-- standby
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'standby', false, null, 'mc'),
          '{"status":"OK","stage":{"award":"standby","revealed":false}}'::jsonb, 'standby shown');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'award', 'phase is award');
select is((select payload from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          '{"award":"standby","revealed":false,"image_key":"awards-title","image":"awards-title-aaaa1111.png"}'::jsonb,
          'standby payload carries the title image only');

-- the MVP title, without its winner
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', false, '{"award":"standby","revealed":false}', 'mc') ->> 'status',
          'OK', 'show mvp');
select is((select payload ->> 'image' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'mvp-title-bbbb2222.png', 'mvp title on screen');
select is((select payload ->> 'image_key' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'mvp-title', 'image key is mvp-title');
select ok((select payload::text not like '%mvp-winner-cccc3333%' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'the winner image is nowhere in the public payload before reveal');
select ok((select payload::text not like '%mvp-winner%' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'not even the winner image key');

-- a second phone (or a retried tap) with the old state
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', false, '{"award":"standby","revealed":false}', 'mc'),
          '{"status":"ALREADY_MOVED","stage":{"award":"mvp","revealed":false}}'::jsonb, 'stale from refused with the current stage');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"standby","revealed":false}', 'mc') ->> 'status',
          'ALREADY_MOVED', 'a stale reveal is refused too');
select is((select payload ->> 'image_key' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'mvp-title', 'still on the mvp title');

-- reveal
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"mvp","revealed":false}', 'mc'),
          '{"status":"OK","stage":{"award":"mvp","revealed":true}}'::jsonb, 'reveal mvp');
select is((select payload from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          '{"award":"mvp","revealed":true,"image_key":"mvp-winner","image":"mvp-winner-cccc3333.png"}'::jsonb, 'winner on screen');
select isnt((select revealed_at from public.stage_award_notes where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp'),
            null, 'revealed_at set');
-- (now() is fixed inside the test transaction, so back-date the first reveal to tell the two apart)
update public.stage_award_notes set revealed_at = '2026-12-08 20:00+08'
 where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp';
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"mvp","revealed":true}', 'mc') ->> 'status',
          'NOT_ON_TITLE', 'cannot reveal twice');

-- next award: no title of its own yet, so the awards title stands in; no winner image, so no reveal
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'social_butterfly', false, '{"award":"mvp","revealed":true}', 'mc') ->> 'status',
          'OK', 'show social butterfly');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'social_butterfly', true, '{"award":"social_butterfly","revealed":false}', 'mc'),
          '{"status":"IMAGE_MISSING","stage":{"award":"social_butterfly","revealed":false}}'::jsonb, 'reveal needs the winner image');
select is((select payload ->> 'revealed' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'false', 'still on the title');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'nourish_heart', false, '{"award":"social_butterfly","revealed":false}', 'mc') ->> 'status',
          'OK', 'show nourish heart');
select is((select payload from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          '{"award":"nourish_heart","revealed":false,"image_key":"awards-title","image":"awards-title-aaaa1111.png"}'::jsonb,
          'missing award title falls back to the awards title');
select is(public.award_state('00000000-0000-0000-0000-0000000000ed') -> 'stage', '{"award":"nourish_heart","revealed":false}'::jsonb,
          'award_state reports the award on screen');

-- uploading the title of the award on screen replaces the awards-title fallback live; nothing else touches the stage
insert into saved select 'rev2', rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed';
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'nourish_heart-title', 'nh-title.png', 'admin') ->> 'status', 'OK', 'title uploaded');
select is((select payload from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          '{"award":"nourish_heart","revealed":false,"image_key":"nourish_heart-title","image":"nh-title.png"}'::jsonb,
          'the fallback gives way to the new title');
select ok((select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed') > (select v from saved where k = 'rev2'),
          'rev bumped by the title swap');
update saved set v = (select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed') where k = 'rev2';
-- the winner image (a leak) and another award's title leave the stage alone
select public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'nourish_heart-winner', 'nh-winner.png', 'admin');
select public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'social_butterfly-title', 'sb-title.png', 'admin');
select is((select payload from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          '{"award":"nourish_heart","revealed":false,"image_key":"nourish_heart-title","image":"nh-title.png"}'::jsonb,
          'a winner image or another award title never reaches the stage');
select is((select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), (select v from saved where k = 'rev2'),
          'and rev stays');
delete from public.stage_award_images
 where event_id = '00000000-0000-0000-0000-0000000000ed' and image_key in ('nourish_heart-title', 'nourish_heart-winner', 'social_butterfly-title');

-- invalid requests
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'standby', true, '{"award":"nourish_heart","revealed":false}', 'mc') ->> 'status',
          'NOT_ON_TITLE', 'standby cannot be revealed');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"nourish_heart","revealed":false}', 'mc') ->> 'status',
          'NOT_ON_TITLE', 'reveal only the award whose title is on screen');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'karaoke', false, '{"award":"nourish_heart","revealed":false}', 'mc') ->> 'status',
          'INVALID_AWARD', 'unknown step refused');
select is((select payload ->> 'award' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'nourish_heart', 'refusals leave the stage alone');

-- going back to an earlier award shows its title again; revealing again keeps the first revealed_at
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', false, '{"award":"nourish_heart","revealed":false}', 'mc') ->> 'status',
          'OK', 'back to the mvp title');
select is((select payload ->> 'image_key' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'mvp-title', 'title again, winner hidden');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"mvp","revealed":false}', 'mc') ->> 'status',
          'OK', 'reveal mvp again');
select is((select revealed_at from public.stage_award_notes
            where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp'),
          '2026-12-08 20:00+08'::timestamptz, 'revealed_at keeps the first reveal');

-- replacing the image that is on screen swaps it live
insert into saved select 'rev', rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed';
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'mvp-winner', 'new.png', 'admin'),
          '{"status":"OK","old_object":"mvp-winner-cccc3333.png"}'::jsonb, 'replace returns the old object');
select is((select payload ->> 'image' from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'new.png', 'new image on screen');
select ok((select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed') > (select v from saved where k = 'rev'),
          'rev bumped');
update saved set v = (select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed') where k = 'rev';
select is(public.set_award_image('00000000-0000-0000-0000-0000000000ed', 'mvp-title', 'mvp-title-dddd4444.png', 'admin') ->> 'old_object',
          'mvp-title-bbbb2222.png', 'replace an image that is not on screen');
select is((select rev from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), (select v from saved where k = 'rev'),
          'the stage is not touched');

-- a background video gives way to an award; a prize takes the screen from an award
select is(public.set_stage_video('00000000-0000-0000-0000-0000000000ed', 'welcome', 'admin') ->> 'status', 'OK', 'video plays');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'standby', false, null, 'mc') ->> 'status',
          'OK', 'award over the video');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'award', 'award replaced the video');
select is(public.set_stage('00000000-0000-0000-0000-0000000000ed', 'intro', '00000000-0000-0000-0000-0000000000b2', 'mc') ->> 'status',
          'OK', 'prize over the award');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'intro', 'prize on screen');

-- clear
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', null, false, '{"award":"standby","revealed":false}', 'mc'),
          '{"status":"ALREADY_MOVED","stage":null}'::jsonb, 'clear from a stale state refused');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', null, false, null, 'mc') ->> 'status',
          'NOT_SHOWING', 'clear never blanks a prize');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'intro', 'prize still on screen');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'closing', false, null, 'mc') ->> 'status', 'OK', 'show closing');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', null, false, '{"award":"closing","revealed":false}', 'mc'),
          '{"status":"OK","stage":null}'::jsonb, 'clear');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'), 'idle', 'back to idle');

-- notes
select is(public.set_award_note('00000000-0000-0000-0000-0000000000ed', 'mvp', '  Ayu & Komang (say: Ah-yoo)  ', 'admin') ->> 'status', 'OK', 'note saved');
select is((select mc_note from public.stage_award_notes where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp'),
          'Ayu & Komang (say: Ah-yoo)', 'note trimmed, reveal time kept');
select is(public.set_award_note('00000000-0000-0000-0000-0000000000ed', 'beoty', repeat('x', 2001), 'admin') ->> 'status', 'INVALID', 'note too long');
select is(public.set_award_note('00000000-0000-0000-0000-0000000000ed', 'standby', 'x', 'admin') ->> 'status', 'INVALID_AWARD', 'standby has no note');
select is(public.set_award_note('00000000-0000-0000-0000-0000000000ed', 'beoty', '   ', 'admin') ->> 'status', 'OK', 'empty note ok');
select is((select mc_note from public.stage_award_notes where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'beoty'),
          null, 'empty note stored as null');

-- award_state
select is(jsonb_array_length(public.award_state('00000000-0000-0000-0000-0000000000ed') -> 'images'), 3, 'three images listed');
select is((select n ->> 'mc_note' from jsonb_array_elements(public.award_state('00000000-0000-0000-0000-0000000000ed') -> 'notes') n
            where n ->> 'award' = 'mvp'), 'Ayu & Komang (say: Ah-yoo)', 'notes listed');
select is(public.award_state('00000000-0000-0000-0000-0000000000ed') -> 'stage', 'null'::jsonb, 'stage null when not on awards');

-- rundown segments of kind awards
select is(public.admin_save_segment('00000000-0000-0000-0000-0000000000ed', null,
          '{"title":"Nourish Awards","planned_time":"20:00","duration_min":30,"kind":"awards"}', 'admin') ->> 'status', 'OK', 'awards segment');
select is(public.admin_save_segment('00000000-0000-0000-0000-0000000000ed', null,
          '{"title":"Awards 2","planned_time":"20:30","duration_min":5,"kind":"awards","prize_ids":["00000000-0000-0000-0000-0000000000b2"]}', 'admin') ->> 'status',
          'INVALID', 'prizes only on door_prize segments');
create temp table seg as select (public.admin_save_segment('00000000-0000-0000-0000-0000000000ed', null,
  '{"title":"Draw","planned_time":"19:00","duration_min":10,"kind":"door_prize","prize_ids":["00000000-0000-0000-0000-0000000000b2"]}', 'admin') ->> 'id')::uuid as id;
select is(public.admin_save_segment('00000000-0000-0000-0000-0000000000ed', (select id from seg), '{"kind":"awards"}', 'admin') ->> 'status',
          'OK', 'a door prize segment can become an awards segment');
select is((select count(*)::int from public.segment_prizes where segment_id = (select id from seg)), 0, 'and its prizes are released');

-- audit
select is((select array_agg(distinct action order by action) from public.audit_log
            where event_id = '00000000-0000-0000-0000-0000000000ed' and action in ('stage_award', 'stage_award_reveal', 'stage_award_clear', 'award_image')),
          array['award_image', 'stage_award', 'stage_award_clear', 'stage_award_reveal'], 'every change is audited');

-- a number waiting for the MC blocks the awards
insert into public.draws (event_id, prize_id, slot, winner_guest_id, status, request_id, request_group, round_id) values
  ('00000000-0000-0000-0000-0000000000ed', '00000000-0000-0000-0000-0000000000b2', 1,
   '00000000-0000-0000-0000-000000000012', 'drawn', gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'standby', false, null, 'mc') ->> 'status',
          'DRAW_IN_PROGRESS', 'refused during a draw');

-- rehearsal reset and go live clear the reveal marks; images and notes stay
select is(public.reset_rehearsal_data('00000000-0000-0000-0000-0000000000ed', 'admin') ->> 'status', 'OK', 'reset');
select is((select count(*)::int from public.stage_award_notes
            where event_id = '00000000-0000-0000-0000-0000000000ed' and revealed_at is not null), 0, 'reset clears revealed_at');
select ok((select count(*) = 3 from public.stage_award_images where event_id = '00000000-0000-0000-0000-0000000000ed')
          and (select mc_note = 'Ayu & Komang (say: Ah-yoo)' from public.stage_award_notes
                where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp'), 'reset keeps images and notes');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', false, null, 'mc') ->> 'status',
          'OK', 'mvp title in the rehearsal');
select is(public.set_stage_award('00000000-0000-0000-0000-0000000000ed', 'mvp', true, '{"award":"mvp","revealed":false}', 'mc') ->> 'status',
          'OK', 'revealed in the rehearsal');
select is(public.go_live('00000000-0000-0000-0000-0000000000ed', 'admin') ->> 'status', 'OK', 'go live');
select is((select revealed_at from public.stage_award_notes where event_id = '00000000-0000-0000-0000-0000000000ed' and award_key = 'mvp'),
          null, 'go live clears revealed_at');
select is((select phase from public.stage_state where event_id = '00000000-0000-0000-0000-0000000000ed'),
          'idle', 'go live returns an award on screen to idle');

select * from finish();
rollback;
