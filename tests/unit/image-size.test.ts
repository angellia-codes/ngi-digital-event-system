import { describe, expect, it } from 'vitest';
import { checkStageImage, imageSize } from '@/lib/image-size';

function png(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  new DataView(b.buffer).setUint32(8, 13);
  b.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

function jpeg(w: number, h: number, sof = 0xc0): Uint8Array {
  const out: number[] = [0xff, 0xd8];
  out.push(0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)); // APP0, length 16
  out.push(0xff, 0xdb, 0x00, 0x04, 0x00, 0x00); // DQT, length 4
  out.push(0xff, sof, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, ...new Array(9).fill(0));
  return Uint8Array.from(out);
}

describe('imageSize', () => {
  it('reads a PNG header', () => {
    expect(imageSize(png(1520, 640))).toEqual({ type: 'png', width: 1520, height: 640 });
  });
  it('reads a JPEG SOF0 after other segments', () => {
    expect(imageSize(jpeg(1278, 538))).toEqual({ type: 'jpeg', width: 1278, height: 538 });
  });
  it('reads a progressive JPEG (SOF2)', () => {
    expect(imageSize(jpeg(1520, 640, 0xc2))).toEqual({ type: 'jpeg', width: 1520, height: 640 });
  });
  it('returns null for anything else', () => {
    expect(imageSize(Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + 11) & 255))).toBeNull();
    expect(imageSize(new Uint8Array(0))).toBeNull();
    expect(imageSize(png(1520, 640).slice(0, 20))).toBeNull();
    expect(imageSize(jpeg(1520, 640).slice(0, 30))).toBeNull();
  });
});

describe('checkStageImage', () => {
  it('accepts the right shape, size and weight', () => {
    expect(checkStageImage({ width: 1520, height: 640 }, 2_000_000)).toBe('OK');
    expect(checkStageImage({ width: 1278, height: 538 }, 2_000_000)).toBe('OK');
    expect(checkStageImage({ width: 1522, height: 640 }, 2_000_000)).toBe('OK');
    expect(checkStageImage({ width: 1520, height: 640 }, 4_194_304)).toBe('OK');
  });
  it('refuses the rest', () => {
    expect(checkStageImage({ width: 1920, height: 1080 }, 1000)).toBe('WRONG_SHAPE');
    expect(checkStageImage({ width: 1000, height: 421 }, 1000)).toBe('TOO_SMALL');
    expect(checkStageImage({ width: 1520, height: 640 }, 4_194_305)).toBe('TOO_BIG');
    expect(checkStageImage(null, 1000)).toBe('NOT_IMAGE');
    expect(checkStageImage({ width: 0, height: 0 }, 1000)).toBe('NOT_IMAGE');
  });
});
