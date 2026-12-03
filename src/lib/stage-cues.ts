import type { SlotView, StagePhase, StageRow } from './stage';
import { isAwardKey } from './stage-awards';

/**
 * The sound cues the stage display plays by itself. The files live in `public/sounds/stage/` and are built from the
 * NourishFest sound cue pack (see `docs/2026-12-03-nourishfest-stage-sound-cues.md`).
 * - `roll`: 5 s snare roll whose cymbal lands exactly when a rolling number stops (`ROLL_MS`).
 * - `title`: short TV-static flip when an award title appears, or when a number lands without a roll (reduced effects).
 * - `reveal`: winner stinger + cheer, for a confirmed door-prize winner or an award REVEAL.
 * - `reveal-big`: confetti + stinger + cheer, for the last award of the night (Best Employee of the Year).
 * - `void`: old-TV power-off zap when a winner is not here.
 */
export type CueName = 'roll' | 'title' | 'reveal' | 'reveal-big' | 'void';
export type CueAction = CueName | 'stop-roll';

export const CUE_FILES: Record<CueName, string> = {
  roll: '/sounds/stage/draw-roll.mp3',
  title: '/sounds/stage/title.mp3',
  reveal: '/sounds/stage/reveal.mp3',
  'reveal-big': '/sounds/stage/reveal-big.mp3',
  void: '/sounds/stage/void.mp3',
};

/** The award that gets confetti on its reveal: the last and biggest one. */
export const BIG_AWARD = 'beoty';

/** What the cue logic needs to know about one stage state. */
export type CueSnap = {
  phase: StagePhase;
  rolling: number;
  landed: number;
  revealed: number;
  award: string | null;
  awardRevealed: boolean;
};

export function cueSnap(row: StageRow, views: readonly SlotView[]): CueSnap {
  const count = (k: SlotView['kind']) => views.filter((v) => v.kind === k).length;
  return {
    phase: row.phase,
    rolling: count('rolling'),
    landed: count('landed'),
    revealed: count('revealed'),
    award: row.phase === 'award' && typeof row.payload.award === 'string' ? row.payload.award : null,
    awardRevealed: row.phase === 'award' && row.payload.revealed === true,
  };
}

/**
 * The cues to play when the stage moves from `prev` to `next`. `prev` is null for the first state after a load, which
 * is never an event: reopening the display mid-show stays silent. At most one sound cue per change.
 */
export function cuesFor(prev: CueSnap | null, next: CueSnap): CueAction[] {
  if (!prev) return [];
  const out: CueAction[] = [];

  // The roll must not run on into another screen (a void, a cleared stage, a video, the awards).
  const inDraw = (p: StagePhase) => p === 'rolling' || p === 'revealed';
  if (inDraw(prev.phase) && !inDraw(next.phase)) out.push('stop-roll');

  // Door prize draw.
  if (next.phase === 'void' && prev.phase !== 'void') return [...out, 'void'];
  if (next.revealed > prev.revealed) return [...out, 'reveal'];
  if (next.rolling > prev.rolling) return [...out, 'roll'];
  if (next.landed > prev.landed && prev.rolling === 0) return [...out, 'title'];

  // Awards. Standby and closing (the NOURISH AWARDS title) stay silent.
  if (next.phase === 'award' && next.award && isAwardKey(next.award)) {
    const sameAward = prev.phase === 'award' && prev.award === next.award;
    if (sameAward && next.awardRevealed && !prev.awardRevealed) return [...out, next.award === BIG_AWARD ? 'reveal-big' : 'reveal'];
    if (!next.awardRevealed && (!sameAward || prev.awardRevealed)) return [...out, 'title'];
  }
  return out;
}
