import { describe, expect, it } from 'vitest';
import { describeNoteSave, describeStageMove, describeUpload, imageLabel } from '@/lib/admin-awards-text';
import { IMAGE_KEYS } from '@/lib/stage-awards';

describe('describeUpload', () => {
  it('explains each refusal in plain words', () => {
    expect(describeUpload('WRONG_SHAPE')).toBe('Not the LED shape — export the Canva page at 1520 × 640.');
    expect(describeUpload('TOO_BIG')).toMatch(/4 MB/);
    expect(describeUpload('NOT_IMAGE')).toMatch(/PNG or JPEG/);
    expect(describeUpload('TOO_SMALL')).toMatch(/too small/);
    expect(describeUpload('INVALID_IMAGE')).toMatch(/Unknown image/);
  });
  it('treats a platform 413 as too big whatever the body said', () => {
    expect(describeUpload('RETRYABLE_ERROR', 413)).toBe('File too large — max 4 MB.');
  });
  it('falls back for unknown statuses', () => {
    expect(describeUpload('RETRYABLE_ERROR', 0)).toMatch(/Upload failed/);
  });
});

describe('describeNoteSave / describeStageMove', () => {
  it('maps statuses', () => {
    expect(describeNoteSave('INVALID_AWARD')).toMatch(/Unknown award/);
    expect(describeNoteSave('X')).toMatch(/Could not save/);
    expect(describeStageMove('ALREADY_MOVED')).toMatch(/already moved/);
    expect(describeStageMove('DRAW_IN_PROGRESS')).toMatch(/draw/);
    expect(describeStageMove('X')).toMatch(/Could not change/);
  });
});

describe('imageLabel', () => {
  it('labels every image slot distinctly', () => {
    const labels = IMAGE_KEYS.map(imageLabel);
    expect(new Set(labels).size).toBe(IMAGE_KEYS.length);
    expect(imageLabel('mvp-winner')).toBe('MVP OF DEPARTMENT — winner');
    expect(imageLabel('awards-title')).toMatch(/opening/);
  });
});
