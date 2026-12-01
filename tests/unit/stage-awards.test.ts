import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { AWARDS, STEP_KEYS, IMAGE_KEYS, imageKeyFor, awardButton, stageAwardUrl } from '@/lib/stage-awards';

describe('stage awards', () => {
  it('lists the steps in show order', () => {
    expect(STEP_KEYS).toEqual(['standby','mvp','social_butterfly','nourish_heart','unsung_hero','breakthrough','google_review','beoty','closing']);
    expect(AWARDS.find((a) => a.key === 'google_review')?.label).toBe('MOST MENTIONED ON GOOGLE REVIEW OF THE YEAR');
  });
  it('has 15 unique image keys', () => {
    expect(IMAGE_KEYS).toHaveLength(15);
    expect(new Set(IMAGE_KEYS).size).toBe(15);
    expect(IMAGE_KEYS).toContain('awards-title');
    expect(IMAGE_KEYS).toContain('beoty-winner');
  });
  it('maps a stage step to its image', () => {
    expect(imageKeyFor({ award: 'standby', revealed: false })).toBe('awards-title');
    expect(imageKeyFor({ award: 'closing', revealed: false })).toBe('awards-title');
    expect(imageKeyFor({ award: 'mvp', revealed: false })).toBe('mvp-title');
    expect(imageKeyFor({ award: 'mvp', revealed: true })).toBe('mvp-winner');
  });
  it('picks the one big MC button', () => {
    expect(awardButton(null)).toMatchObject({ label: 'start', key: 'standby', reveal: false });
    expect(awardButton({ award: 'standby', revealed: false })).toMatchObject({ label: 'show', key: 'mvp', reveal: false });
    expect(awardButton({ award: 'mvp', revealed: false })).toMatchObject({ label: 'reveal', key: 'mvp', reveal: true });
    expect(awardButton({ award: 'mvp', revealed: true })).toMatchObject({ label: 'next', key: 'social_butterfly', reveal: false });
    expect(awardButton({ award: 'beoty', revealed: true })).toMatchObject({ label: 'closing', key: 'closing', reveal: false });
    expect(awardButton({ award: 'closing', revealed: false })).toBeNull();
  });
  it('returns no button for a garbage step from the database', () => {
    expect(awardButton({ award: 'bogus' as never, revealed: false })).toBeNull();
    expect(awardButton({ award: '' as never, revealed: true })).toBeNull();
  });
  it('matches the keys the database accepts', () => {
    const sql = readFileSync('supabase/migrations/20261201000023_awards_stage.sql', 'utf8');
    const list = sql.match(/v_steps text\[\] := array\[([^\]]*)\]/)?.[1] ?? '';
    expect(list.split(',').map((s) => s.trim().replace(/'/g, ''))).toEqual([...STEP_KEYS]);
  });
  it('builds the public storage URL', () => {
    expect(stageAwardUrl('https://x.supabase.co/', 'mvp-title-ab12cd34.png'))
      .toBe('https://x.supabase.co/storage/v1/object/public/stage-awards/mvp-title-ab12cd34.png');
  });
});
