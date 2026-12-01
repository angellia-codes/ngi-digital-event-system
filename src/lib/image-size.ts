/** Reads the pixel size of a PNG or JPEG from its header, without decoding it. */
export type ImageInfo = { type: 'png' | 'jpeg'; width: number; height: number };

export const STAGE_IMAGE_MAX_BYTES = 4_194_304;
export const STAGE_IMAGE_RATIO = 2.375;
export const STAGE_IMAGE_MIN_WIDTH = 1278;

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const u16 = (b: Uint8Array, i: number): number => (b[i] << 8) | b[i + 1];
const u32 = (b: Uint8Array, i: number): number => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

export function imageSize(b: Uint8Array): ImageInfo | null {
  if (b.length >= 24 && PNG_SIG.every((v, i) => b[i] === v) && u32(b, 12) === 0x49484452) {
    return { type: 'png', width: u32(b, 16), height: u32(b, 20) };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 3 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      if (m === 0xff) { i += 1; continue; } // fill byte
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; } // markers without a length
      if (m === 0xd9 || m === 0xda) return null; // end of image / start of scan before any frame header
      if (m >= 0xc0 && m <= 0xc3) {
        if (i + 8 >= b.length) return null;
        return { type: 'jpeg', height: u16(b, i + 5), width: u16(b, i + 7) };
      }
      i += 2 + u16(b, i + 2);
    }
  }
  return null;
}

export type StageImageCheck = 'OK' | 'NOT_IMAGE' | 'TOO_BIG' | 'WRONG_SHAPE' | 'TOO_SMALL';

/** The upload rules: PNG or JPEG, at most 4 MB, ratio 2.375 (+/- 1%), at least 1278 px wide. */
export function checkStageImage(size: { width: number; height: number } | null, bytes: number): StageImageCheck {
  if (!size || size.width <= 0 || size.height <= 0) return 'NOT_IMAGE';
  if (bytes > STAGE_IMAGE_MAX_BYTES) return 'TOO_BIG';
  if (Math.abs(size.width / size.height - STAGE_IMAGE_RATIO) / STAGE_IMAGE_RATIO > 0.01) return 'WRONG_SHAPE';
  if (size.width < STAGE_IMAGE_MIN_WIDTH) return 'TOO_SMALL';
  return 'OK';
}
