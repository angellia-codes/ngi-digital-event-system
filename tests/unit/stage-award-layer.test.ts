import { describe, it, expect } from 'vitest';
import { DEFAULT_OPTIONS, type StageRow } from '@/lib/stage';
import { awardImageList, awardLayerSrc, nextShown } from '@/lib/stage-award-layer';

const SB = 'https://x.supabase.co';
const awardRow = (payload: StageRow['payload'], phase: StageRow['phase'] = 'award'): StageRow =>
  ({ rev: 1, phase, payload, options: DEFAULT_OPTIONS });

describe('nextShown (keep until loaded)', () => {
  it('shows nothing until the wanted image has loaded', () => {
    expect(nextShown(null, 'a.png', new Set())).toBeNull();
  });
  it('keeps the title while the winner loads', () => {
    expect(nextShown('a.png', 'b.png', new Set(['a.png']))).toBe('a.png');
  });
  it('switches once the wanted image has loaded', () => {
    expect(nextShown('a.png', 'b.png', new Set(['a.png', 'b.png']))).toBe('b.png');
  });
  it('goes away at once when the phase leaves award', () => {
    expect(nextShown('b.png', null, new Set(['b.png']))).toBeNull();
  });
  it('shows the first image as soon as it has loaded', () => {
    expect(nextShown(null, 'a.png', new Set(['a.png']))).toBe('a.png');
  });
  it('keeps the current image when the wanted one is the same', () => {
    expect(nextShown('a.png', 'a.png', new Set(['a.png']))).toBe('a.png');
  });
});

describe('awardLayerSrc', () => {
  it('builds the public URL of the image on screen in the award phase', () => {
    expect(awardLayerSrc(SB, awardRow({ award: 'mvp', revealed: false, image_key: 'mvp-title', image: 'mvp-title-x1.png' })))
      .toBe('https://x.supabase.co/storage/v1/object/public/stage-awards/mvp-title-x1.png');
  });
  it('is null outside the award phase, even with an image in the payload', () => {
    expect(awardLayerSrc(SB, awardRow({ image: 'mvp-winner-x.png' }, 'idle'))).toBeNull();
    expect(awardLayerSrc(SB, awardRow({ video: 'welcome' }, 'video'))).toBeNull();
  });
  it('is null with no row or no image yet', () => {
    expect(awardLayerSrc(SB, null)).toBeNull();
    expect(awardLayerSrc(SB, awardRow({ award: 'mvp', revealed: false }))).toBeNull();
    expect(awardLayerSrc(SB, awardRow({ award: 'mvp', revealed: false, image: '' }))).toBeNull();
  });
  it('ignores an image that is not a string', () => {
    expect(awardLayerSrc(SB, awardRow({ image: 42 as unknown as string }))).toBeNull();
  });
});

describe('awardImageList', () => {
  it('returns key and public URL for each known image, in the given order', () => {
    expect(awardImageList(`${SB}/`, [
      { key: 'awards-title', object_name: 'awards-title-a1.png', updated_at: 't' },
      { key: 'mvp-winner', object_name: 'mvp winner b2.jpg', updated_at: 't' },
    ])).toEqual([
      { key: 'awards-title', url: 'https://x.supabase.co/storage/v1/object/public/stage-awards/awards-title-a1.png' },
      { key: 'mvp-winner', url: 'https://x.supabase.co/storage/v1/object/public/stage-awards/mvp%20winner%20b2.jpg' },
    ]);
  });
  it('drops unknown keys and rows without an object name', () => {
    expect(awardImageList(SB, [
      { key: 'karaoke-title', object_name: 'k.png', updated_at: 't' },
      { key: 'mvp-title', object_name: '', updated_at: 't' },
    ])).toEqual([]);
  });
});
