/** Pure helpers for the MC Awards tab (spec 2026-12-01 §7). */
import { AWARDS, isAwardKey, isStepKey, type AwardKey, type AwardStage } from './stage-awards';
import type { StringKey } from './i18n/strings';

export type AwardNote = { award: string; mc_note: string | null; revealed_at: string | null };
export type AwardsData = { notes: AwardNote[]; stage: AwardStage | null; images: { key: string }[] };

export type AwardStatus =
  | { kind: 'off' }
  | { kind: 'standby' }
  | { kind: 'closing' }
  | { kind: 'title' | 'winner'; label: string };

export const awardLabel = (k: AwardKey): string => AWARDS.find((a) => a.key === k)?.label ?? k;

/** What the stage screen is showing, for the status line. A missing or unknown stage reads as "not on Awards". */
export function awardStatus(s: AwardStage | null): AwardStatus {
  if (!s || !isStepKey(s.award)) return { kind: 'off' };
  if (s.award === 'standby') return { kind: 'standby' };
  if (s.award === 'closing') return { kind: 'closing' };
  return { kind: s.revealed ? 'winner' : 'title', label: awardLabel(s.award) };
}

/** The notice to show after a `set_stage_award` status (`null` = nothing to say). */
export function awardNoticeKey(status: string): StringKey | null {
  switch (status) {
    case 'OK': return null;
    case 'ALREADY_MOVED': case 'NOT_SHOWING': case 'NOT_ON_TITLE': return 'mc.award_moved';
    case 'DRAW_IN_PROGRESS': return 'mc.award_draw_live';
    case 'IMAGE_MISSING': return 'mc.award_image_missing';
    default: return 'mc.error';
  }
}

export function buttonLabelKey(label: 'start' | 'show' | 'reveal' | 'next' | 'closing'): StringKey {
  return ({
    start: 'mc.award_start', show: 'mc.award_show', reveal: 'mc.award_reveal', next: 'mc.award_next', closing: 'mc.award_closing',
  } as const)[label];
}

export const noteFor = (notes: AwardNote[], key: AwardKey): AwardNote =>
  notes.find((n) => n.award === key) ?? { award: key, mc_note: null, revealed_at: null };

export const isCurrentAward = (s: AwardStage | null, key: AwardKey): boolean => !!s && isAwardKey(s.award) && s.award === key;

/** Cue-card line for an award's MC note: the note, "no note" when none was written, or a reprint warning when the notes did not load. */
export const cueNoteText = (notes: AwardNote[] | null | undefined, key: AwardKey): string =>
  !notes ? 'MC notes not loaded — reprint' : noteFor(notes, key).mc_note || 'no note';
