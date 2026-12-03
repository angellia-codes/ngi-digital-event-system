/**
 * The admin sound board: every cue of the "NourishFest 2026 Sound Cues" pack. The admin console sends a cue, the stage
 * display plays it through the venue PA. Keys must match the list in `send_stage_sound`
 * (`supabase/migrations/20261203000024_stage_sound_board.sql`). Files: `public/sounds/pack/<key>.mp3`, 192 kbps,
 * level-matched (stingers -14 LUFS, effects -16 to -18, beds -20/-22 so they sit under a mic).
 */
export type SoundGroup = 'opening' | 'bod' | 'mc' | 'awards' | 'got' | 'closing';

export const SOUND_GROUPS: readonly { key: SoundGroup; label: string }[] = [
  { key: 'opening', label: 'Opening / walk-in' },
  { key: 'bod', label: 'BOD speech' },
  { key: 'mc', label: 'MC transitions' },
  { key: 'awards', label: 'Awards' },
  { key: 'got', label: 'Nourish GOT Talent' },
  { key: 'closing', label: 'Closing' },
];

export const SOUND_CUES = [
  { key: 'opening_cassette', group: 'opening', label: 'Cassette in + PLAY', seconds: 5.7, loop: false },
  { key: 'opening_vhs_rewind', group: 'opening', label: 'VHS rewind', seconds: 10.7, loop: false },
  { key: 'opening_crt_on', group: 'opening', label: 'Old TV power on', seconds: 4.6, loop: false },
  { key: 'bod_walk_up', group: 'bod', label: 'Walk-up stinger (IN)', seconds: 20.1, loop: false },
  { key: 'bod_speech_bed', group: 'bod', label: 'Speech background', seconds: 83.4, loop: true },
  { key: 'bod_walk_off', group: 'bod', label: 'Walk-off stinger (OUT)', seconds: 20.1, loop: false },
  { key: 'mc_tape_stop', group: 'mc', label: 'Tape stop', seconds: 2.6, loop: false },
  { key: 'mc_pager', group: 'mc', label: 'Pager beeps', seconds: 5.6, loop: false },
  { key: 'mc_static', group: 'mc', label: 'Channel-flip static', seconds: 1.1, loop: false },
  { key: 'awards_bed', group: 'awards', label: 'Awards background', seconds: 75.7, loop: true },
  { key: 'awards_drum_roll_long', group: 'awards', label: 'Drum roll (10 s)', seconds: 10.0, loop: false },
  { key: 'awards_drum_roll_short', group: 'awards', label: 'Drum roll + cymbal', seconds: 4.7, loop: false },
  { key: 'awards_reveal_stinger', group: 'awards', label: 'Winner stinger', seconds: 4.5, loop: false },
  { key: 'awards_applause', group: 'awards', label: 'Crowd cheer', seconds: 10.9, loop: false },
  { key: 'awards_confetti', group: 'awards', label: 'Confetti cannon', seconds: 10.2, loop: false },
  { key: 'got_intro', group: 'got', label: 'Intro (before act)', seconds: 15.1, loop: false },
  { key: 'got_outro', group: 'got', label: 'Outro (after act)', seconds: 10.1, loop: false },
  { key: 'closing_vhs_eject', group: 'closing', label: 'VHS eject', seconds: 4.3, loop: false },
  { key: 'closing_crt_off', group: 'closing', label: 'Old TV power off', seconds: 0.4, loop: false },
] as const satisfies readonly { key: string; group: SoundGroup; label: string; seconds: number; loop: boolean }[];

export type SoundCueKey = (typeof SOUND_CUES)[number]['key'];
export type SoundCue = (typeof SOUND_CUES)[number];
export const SOUND_CUE_KEYS = SOUND_CUES.map((c) => c.key) as [SoundCueKey, ...SoundCueKey[]];

export function soundCue(key: string | null | undefined): SoundCue | undefined {
  return SOUND_CUES.find((c) => c.key === key);
}

export const soundFile = (key: SoundCueKey): string => `/sounds/pack/${key}.mp3`;

export type BoardAction = 'play' | 'stop' | 'stop_all';
export type BoardCommand = { seq: number; action: BoardAction; cue: SoundCueKey | null };

/** A cue older than this when the display finally sees it (polling after a dropped connection) is skipped: a late
 *  stinger is worse than none. Realtime deliveries are always played. */
export const STALE_MS = 5_000;

/** Normalises a stage_sound row (Realtime) or the stage API answer. Returns null if it is not a valid command. */
export function parseCommand(raw: unknown): BoardCommand | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const seq = Number(r.seq);
  if (!Number.isFinite(seq) || seq < 1) return null;
  if (r.action === 'stop_all') return { seq, action: 'stop_all', cue: null };
  if (r.action !== 'play' && r.action !== 'stop') return null;
  const cue = soundCue(typeof r.cue === 'string' ? r.cue : null);
  return cue ? { seq, action: r.action, cue: cue.key } : null;
}

/**
 * Decides whether the display should act on a command. `last` is the highest seq seen so far (null until the first
 * read, which is never played: opening the display must not replay the last tap). `ageMs` is known only for polled
 * reads.
 */
export function shouldRun(last: number | null, cmd: BoardCommand, ageMs: number | null): boolean {
  if (last === null) return false;
  if (cmd.seq <= last) return false;
  return ageMs === null || ageMs <= STALE_MS;
}
