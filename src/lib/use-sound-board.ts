'use client';
import { createClient } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';
import { api } from './client';
import { parseCommand, shouldRun, type BoardCommand } from './sound-board';
import type { StageConfig } from './use-stage';

const POLL_AFTER_MS = 5_000; // Realtime must be down this long before polling starts
const POLL_MS = 2_000;

/**
 * Listens for sound-board commands from the admin console (the stage_sound row) and hands each new one to `run`.
 * Realtime first; if it is down, the stage API is polled and commands older than a few seconds are skipped.
 * The command that is already there when the display opens is never played.
 */
export function useSoundBoard(cfg: StageConfig, run: (cmd: BoardCommand) => void) {
  const last = useRef<number | null>(null);
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    let alive = true;
    let realtimeUp = false;
    let poller: ReturnType<typeof setInterval> | undefined;
    let pollStart: ReturnType<typeof setTimeout> | undefined;

    const take = (cmd: BoardCommand | null, ageMs: number | null) => {
      if (!cmd || !alive) return;
      if (shouldRun(last.current, cmd, ageMs)) runRef.current(cmd);
      if (last.current !== null) last.current = Math.max(last.current, cmd.seq);
    };

    const fetchNow = async (first: boolean) => {
      const r = await api<{ seq: number; action: string | null; cue: string | null; age_ms: number | null }>('/api/stage/sound');
      if (!alive || !r.ok || !r.data) return;
      if (first || last.current === null) {
        last.current = Math.max(last.current ?? 0, Number(r.data.seq) || 0);
        return;
      }
      take(parseCommand(r.data), r.data.age_ms ?? null);
    };

    const startPolling = () => {
      clearTimeout(pollStart);
      pollStart = setTimeout(() => {
        if (realtimeUp || poller) return;
        poller = setInterval(() => fetchNow(false), POLL_MS);
      }, POLL_AFTER_MS);
    };
    const stopPolling = () => {
      clearTimeout(pollStart);
      if (poller) clearInterval(poller);
      poller = undefined;
    };

    fetchNow(true);
    const sb = createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const channel = sb
      .channel('stage-sound')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stage_sound', filter: `event_id=eq.${cfg.eventId}` }, (p) => {
        take(parseCommand(p.new), null);
      })
      .subscribe((status) => {
        realtimeUp = status === 'SUBSCRIBED';
        if (realtimeUp) { stopPolling(); fetchNow(false); } // catch a tap made while the connection was down
        else startPolling();
      });
    startPolling();

    return () => { alive = false; stopPolling(); sb.removeChannel(channel); };
  }, [cfg.url, cfg.anonKey, cfg.eventId]);
}
