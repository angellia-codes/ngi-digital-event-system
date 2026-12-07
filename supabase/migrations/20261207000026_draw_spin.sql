-- MC-controlled draw: START ROLL spins random numbers on the projector, STOP draws.
-- The spin is cosmetic and picks nobody. It is stored as the 'intro' phase with `spinning: true`, so the phase
-- check constraint and every reader of 'intro' stay as they are. The winner is still picked only by draw_prize,
-- which the operator calls when the MC taps STOP.

create or replace function public.set_stage(p_event uuid, p_phase text, p_prize_id uuid, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  pr public.prizes%rowtype;
  v_free int;
  v_payload jsonb;
begin
  if p_phase not in ('idle', 'intro', 'spin') then
    return jsonb_build_object('status', 'INVALID_PHASE');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('draw:' || p_event::text, 0));
  if exists (select 1 from public.draws where event_id = p_event and status = 'drawn') then
    return jsonb_build_object('status', 'DRAW_IN_PROGRESS');
  end if;
  if p_phase = 'idle' then
    perform public.stage_write(p_event, 'idle', '{}'::jsonb);
  else
    select * into pr from public.prizes where id = p_prize_id and event_id = p_event;
    if not found then
      return jsonb_build_object('status', 'PRIZE_NOT_FOUND');
    end if;
    v_payload := jsonb_build_object(
      'round_id', null, 'batch', pr.draw_as_batch, 'slots', '[]'::jsonb,
      'prize', jsonb_build_object('id', pr.id, 'name', pr.name, 'tier', pr.tier, 'quantity', pr.quantity));
    if p_phase = 'spin' then
      -- Same free-slot count draw_prize uses: a batch fills every free slot, a single prize one.
      select count(*) into v_free
        from generate_series(1, pr.quantity) s
       where not exists (select 1 from public.draws d where d.prize_id = pr.id and d.slot = s and d.status in ('drawn', 'confirmed'));
      if v_free = 0 then
        return jsonb_build_object('status', 'PRIZE_COMPLETE');
      end if;
      -- spin_max: the highest Door Prize number handed out, so the spinning digits look like real numbers.
      v_payload := v_payload || jsonb_build_object('spinning', true,
                                                   'spin_slots', case when pr.draw_as_batch then v_free else 1 end,
                                                   'spin_max', (select max(c.prize_number) from public.check_ins c where c.event_id = p_event));
    end if;
    perform public.stage_write(p_event, 'intro', v_payload);
  end if;
  perform public.audit(p_event, public.actor_type_of(p_actor), p_actor, 'stage_' || p_phase, 'stage', p_event::text,
                       case when p_phase = 'idle' then '{}'::jsonb else jsonb_build_object('prize_id', p_prize_id) end);
  return jsonb_build_object('status', 'OK');
end $$;

-- What the operator phone polls every 2 seconds. Adds `spinning` and `spin_prize_id`, so a reloaded phone shows STOP.
create or replace function public.draw_current(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions
as $$
declare
  v_round uuid;
  v_stage jsonb := public.get_stage(p_event);
  v_spin boolean := v_stage->>'phase' = 'intro' and coalesce((v_stage->'payload'->>'spinning')::boolean, false);
begin
  select d.round_id into v_round from public.draws d where d.event_id = p_event order by d.sequence desc limit 1;
  return jsonb_build_object(
    'status', 'OK',
    'round', case when v_round is null then null else public.round_json(p_event, v_round) end,
    'oldest_pending_at', (select min(d.drawn_at) from public.draws d where d.event_id = p_event and d.status = 'drawn'),
    'stage', jsonb_build_object('rev', v_stage->'rev', 'phase', v_stage->'phase', 'options', v_stage->'options',
                                'spinning', v_spin,
                                'spin_prize_id', case when v_spin then v_stage->'payload'->'prize'->'id' end),
    'heartbeat_age', public.stage_heartbeat_age(p_event));
end $$;

select public.lock_down_public();
