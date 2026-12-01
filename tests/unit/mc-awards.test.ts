import { describe, expect, it } from 'vitest';
import { awardNoticeKey, awardStatus, buttonLabelKey, cueNoteText, noteFor, type AwardNote } from '@/lib/mc-awards';

describe('awardStatus', () => {
  it('describes what the screen shows', () => {
    expect(awardStatus(null)).toEqual({ kind: 'off' });
    expect(awardStatus({ award: 'standby', revealed: false })).toEqual({ kind: 'standby' });
    expect(awardStatus({ award: 'mvp', revealed: false })).toEqual({ kind: 'title', label: 'MVP OF DEPARTMENT' });
    expect(awardStatus({ award: 'beoty', revealed: true })).toEqual({ kind: 'winner', label: 'BEST EMPLOYEE OF THE YEAR' });
    expect(awardStatus({ award: 'closing', revealed: false })).toEqual({ kind: 'closing' });
  });
  it('treats a garbage step as off', () => {
    expect(awardStatus({ award: 'bogus' as never, revealed: false })).toEqual({ kind: 'off' });
  });
});

describe('awardNoticeKey', () => {
  it('maps statuses to notices', () => {
    expect(awardNoticeKey('OK')).toBeNull();
    expect(awardNoticeKey('ALREADY_MOVED')).toBe('mc.award_moved');
    expect(awardNoticeKey('DRAW_IN_PROGRESS')).toBe('mc.award_draw_live');
    expect(awardNoticeKey('IMAGE_MISSING')).toBe('mc.award_image_missing');
    expect(awardNoticeKey('NOT_SHOWING')).toBe('mc.award_moved');
    expect(awardNoticeKey('NOT_ON_TITLE')).toBe('mc.award_moved');
    expect(awardNoticeKey('RETRYABLE_ERROR')).toBe('mc.error');
    expect(awardNoticeKey('INVALID_AWARD')).toBe('mc.error');
  });
});

describe('buttonLabelKey', () => {
  it('maps button labels to string keys', () => {
    expect(buttonLabelKey('start')).toBe('mc.award_start');
    expect(buttonLabelKey('show')).toBe('mc.award_show');
    expect(buttonLabelKey('reveal')).toBe('mc.award_reveal');
    expect(buttonLabelKey('next')).toBe('mc.award_next');
    expect(buttonLabelKey('closing')).toBe('mc.award_closing');
  });
});

describe('noteFor', () => {
  const notes: AwardNote[] = [{ award: 'mvp', mc_note: 'say Ah-yoo', revealed_at: '2026-12-08T10:00:00Z' }];
  it('finds a note or returns an empty one', () => {
    expect(noteFor(notes, 'mvp').revealed_at).toBe('2026-12-08T10:00:00Z');
    expect(noteFor(notes, 'beoty')).toEqual({ award: 'beoty', mc_note: null, revealed_at: null });
  });
});

describe('cueNoteText', () => {
  const notes: AwardNote[] = [{ award: 'mvp', mc_note: 'Say: Ah-yoo', revealed_at: null }];
  it('prints the note, "no note" for an empty one, and a reprint warning when notes did not load', () => {
    expect(cueNoteText(notes, 'mvp')).toBe('Say: Ah-yoo');
    expect(cueNoteText(notes, 'beoty')).toBe('no note');
    expect(cueNoteText([{ award: 'mvp', mc_note: '', revealed_at: null }], 'mvp')).toBe('no note');
    expect(cueNoteText(null, 'mvp')).toBe('MC notes not loaded — reprint');
    expect(cueNoteText(undefined, 'mvp')).toBe('MC notes not loaded — reprint');
  });
});
