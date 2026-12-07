import { describe, it, expect } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BIG_AWARD, CUE_FILES, cueSnap, cuesFor, type CueSnap } from '@/lib/stage-cues';
import { DEFAULT_OPTIONS, slotViews, type StageRow } from '@/lib/stage';
import { AWARDS } from '@/lib/stage-awards';

const base: CueSnap = { phase: 'idle', spinning: false, rolling: 0, landed: 0, revealed: 0, award: null, awardRevealed: false };
const s = (over: Partial<CueSnap>): CueSnap => ({ ...base, ...over });

describe('cuesFor — START ROLL / STOP', () => {
  const spin = s({ phase: 'intro', spinning: true });
  it('starts the looping roll when START ROLL begins, from the banner, idle or a finished draw', () => {
    expect(cuesFor(s({ phase: 'intro' }), spin)).toEqual(['spin']);
    expect(cuesFor(s({ phase: 'idle' }), spin)).toEqual(['spin']);
    expect(cuesFor(s({ phase: 'revealed', revealed: 1 }), spin)).toEqual(['stop-roll', 'spin']);
  });
  it('stays quiet while the spin continues', () => {
    expect(cuesFor(spin, spin)).toEqual([]);
  });
  it('stops the loop and crashes when STOP lands the numbers (single or batch)', () => {
    expect(cuesFor(spin, s({ phase: 'rolling', landed: 1 }))).toEqual(['stop-roll', 'land']);
    expect(cuesFor(spin, s({ phase: 'rolling', landed: 5 }))).toEqual(['stop-roll', 'land']);
  });
  it('only stops the loop when the spin is cancelled, cleared or replaced by a video', () => {
    expect(cuesFor(spin, s({ phase: 'intro' }))).toEqual(['stop-roll']);
    expect(cuesFor(spin, s({ phase: 'idle' }))).toEqual(['stop-roll']);
    expect(cuesFor(spin, s({ phase: 'video' }))).toEqual(['stop-roll']);
  });
});

describe('cuesFor — door prize draw', () => {
  it('is silent for the first state after a load, even mid-roll or on a revealed winner', () => {
    expect(cuesFor(null, s({ phase: 'rolling', rolling: 1 }))).toEqual([]);
    expect(cuesFor(null, s({ phase: 'revealed', revealed: 3 }))).toEqual([]);
    expect(cuesFor(null, s({ phase: 'award', award: 'mvp', awardRevealed: true }))).toEqual([]);
  });
  it('is silent for SHOW PRIZE', () => {
    expect(cuesFor(s({ phase: 'idle' }), s({ phase: 'intro' }))).toEqual([]);
  });
  it('plays the roll when numbers start rolling (single or batch, once)', () => {
    expect(cuesFor(s({ phase: 'intro' }), s({ phase: 'rolling', rolling: 1 }))).toEqual(['roll']);
    expect(cuesFor(s({ phase: 'intro' }), s({ phase: 'rolling', rolling: 8 }))).toEqual(['roll']);
  });
  it('stays silent when the roll ends on its own (the cymbal is in the roll file)', () => {
    expect(cuesFor(s({ phase: 'rolling', rolling: 1 }), s({ phase: 'rolling', landed: 1 }))).toEqual([]);
  });
  it('plays the TV flip when a number lands with no roll (reduced effects)', () => {
    expect(cuesFor(s({ phase: 'intro' }), s({ phase: 'rolling', landed: 1 }))).toEqual(['title']);
  });
  it('plays the reveal once on CONFIRM, also for a whole batch', () => {
    expect(cuesFor(s({ phase: 'rolling', landed: 1 }), s({ phase: 'revealed', revealed: 1 }))).toEqual(['reveal']);
    expect(cuesFor(s({ phase: 'rolling', landed: 6 }), s({ phase: 'revealed', revealed: 6 }))).toEqual(['reveal']);
  });
  it('stops the roll and plays the power-off on NOT HERE', () => {
    expect(cuesFor(s({ phase: 'rolling', landed: 1 }), s({ phase: 'void' }))).toEqual(['stop-roll', 'void']);
  });
  it('rolls again for a redraw after a void', () => {
    expect(cuesFor(s({ phase: 'void' }), s({ phase: 'rolling', rolling: 1 }))).toEqual(['roll']);
  });
  it('stops the roll when the stage is cleared or switched to a video', () => {
    expect(cuesFor(s({ phase: 'rolling', rolling: 1 }), s({ phase: 'idle' }))).toEqual(['stop-roll']);
    expect(cuesFor(s({ phase: 'rolling', rolling: 1 }), s({ phase: 'video' }))).toEqual(['stop-roll']);
  });
  it('does nothing when nothing that matters changed', () => {
    const x = s({ phase: 'rolling', landed: 2, revealed: 1 });
    expect(cuesFor(x, { ...x })).toEqual([]);
  });
});

describe('cuesFor — awards', () => {
  const award = (key: string, revealed = false) => s({ phase: 'award', award: key, awardRevealed: revealed });
  it('keeps standby and closing silent', () => {
    expect(cuesFor(s({ phase: 'idle' }), award('standby'))).toEqual([]);
    expect(cuesFor(award('beoty', true), award('closing'))).toEqual([]);
  });
  it('plays the TV flip when an award title appears', () => {
    expect(cuesFor(award('standby'), award('mvp'))).toEqual(['title']);
    expect(cuesFor(award('mvp', true), award('social_butterfly'))).toEqual(['title']);
  });
  it('plays the TV flip when the MC re-shows a title from the list', () => {
    expect(cuesFor(award('mvp', true), award('mvp', false))).toEqual(['title']);
  });
  it('plays the reveal on REVEAL, and confetti only for the last award', () => {
    expect(cuesFor(award('mvp'), award('mvp', true))).toEqual(['reveal']);
    expect(cuesFor(award(BIG_AWARD), award(BIG_AWARD, true))).toEqual(['reveal-big']);
    expect(BIG_AWARD).toBe(AWARDS[AWARDS.length - 1].key);
  });
  it('stops a roll that is still going when the awards start', () => {
    expect(cuesFor(s({ phase: 'rolling', rolling: 1 }), award('standby'))).toEqual(['stop-roll']);
  });
});

describe('cueSnap', () => {
  it('counts slot kinds and reads the award only in the award phase', () => {
    const row: StageRow = {
      rev: 1, phase: 'rolling', options: DEFAULT_OPTIONS,
      payload: { round_id: 'r', slots: [
        { slot: 1, number: 11, state: 'revealed', name: 'A' },
        { slot: 2, number: 12, state: 'rolling' },
        { slot: 3, number: 13, state: 'void' },
      ], award: 'mvp', revealed: true },
    };
    const snap = cueSnap(row, slotViews(row, new Map(), Date.now()));
    expect(snap).toEqual({ phase: 'rolling', spinning: false, rolling: 0, landed: 1, revealed: 1, award: null, awardRevealed: false });
    const aw: StageRow = { rev: 2, phase: 'award', options: DEFAULT_OPTIONS, payload: { award: 'mvp', revealed: true } };
    expect(cueSnap(aw, [])).toMatchObject({ award: 'mvp', awardRevealed: true });
  });
});

describe('cue files', () => {
  it.each(Object.entries(CUE_FILES))('%s exists in public/ and is small enough to preload', (_, url) => {
    const p = join(process.cwd(), 'public', url);
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeLessThan(400_000);
  });
});
