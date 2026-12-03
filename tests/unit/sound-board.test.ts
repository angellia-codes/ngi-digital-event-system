import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SOUND_CUES, SOUND_GROUPS, STALE_MS, parseCommand, shouldRun, soundCue, soundFile } from '@/lib/sound-board';

const MIGRATION = 'supabase/migrations/20261203000024_stage_sound_board.sql';

describe('sound board cue list', () => {
  it('has the 19 cues of the pack, each key once', () => {
    expect(SOUND_CUES).toHaveLength(19);
    expect(new Set(SOUND_CUES.map((c) => c.key)).size).toBe(19);
  });
  it('matches the list the database accepts, exactly', () => {
    const sql = readFileSync(join(process.cwd(), MIGRATION), 'utf8');
    const block = sql.slice(sql.indexOf('v_cue not in ('), sql.indexOf(')) then', sql.indexOf('v_cue not in (')));
    const dbKeys = [...block.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(dbKeys).toEqual(SOUND_CUES.map((c) => c.key).sort());
  });
  it('puts every cue in a known group, and every group has cues', () => {
    const groups = SOUND_GROUPS.map((g) => g.key);
    for (const c of SOUND_CUES) expect(groups).toContain(c.group);
    for (const g of groups) expect(SOUND_CUES.some((c) => c.group === g)).toBe(true);
  });
  it('only the two backgrounds loop', () => {
    expect(SOUND_CUES.filter((c) => c.loop).map((c) => c.key).sort()).toEqual(['awards_bed', 'bod_speech_bed']);
  });
  it.each(SOUND_CUES.map((c) => [c.key]))('%s has its file in public/sounds/pack', (key) => {
    const p = join(process.cwd(), 'public', soundFile(key as (typeof SOUND_CUES)[number]['key']));
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeLessThan(2_200_000);
  });
});

describe('parseCommand', () => {
  it('accepts play / stop with a known cue, and stop_all without one', () => {
    expect(parseCommand({ seq: 3, action: 'play', cue: 'got_intro' })).toEqual({ seq: 3, action: 'play', cue: 'got_intro' });
    expect(parseCommand({ seq: '4', action: 'stop', cue: 'awards_bed', event_id: 'x', sent_at: 'y' })).toEqual({ seq: 4, action: 'stop', cue: 'awards_bed' });
    expect(parseCommand({ seq: 5, action: 'stop_all', cue: null })).toEqual({ seq: 5, action: 'stop_all', cue: null });
  });
  it.each([
    null, undefined, 'x', {}, { seq: 0, action: 'play', cue: 'got_intro' }, { seq: 1, action: 'play', cue: 'karaoke' },
    { seq: 1, action: 'play', cue: null }, { seq: 1, action: 'blast', cue: 'got_intro' }, { seq: 'abc', action: 'stop_all' },
  ])('rejects %j', (bad) => {
    expect(parseCommand(bad)).toBeNull();
  });
});

describe('shouldRun', () => {
  const cmd = { seq: 7, action: 'play' as const, cue: soundCue('mc_pager')!.key };
  it('never plays before the first read (opening the display does not replay the last tap)', () => {
    expect(shouldRun(null, cmd, null)).toBe(false);
  });
  it('plays a newer command, never the same or an older one', () => {
    expect(shouldRun(6, cmd, null)).toBe(true);
    expect(shouldRun(7, cmd, null)).toBe(false);
    expect(shouldRun(9, cmd, null)).toBe(false);
  });
  it('skips a polled command that is too old', () => {
    expect(shouldRun(6, cmd, 1_200)).toBe(true);
    expect(shouldRun(6, cmd, STALE_MS)).toBe(true);
    expect(shouldRun(6, cmd, STALE_MS + 1)).toBe(false);
  });
});
