/** Plain-words text for the admin Awards page (spec 2026-12-01 §7). */
import { AWARDS, type ImageKey } from './stage-awards';

export const UPLOAD_ERRORS: Record<string, string> = {
  NOT_IMAGE: 'That file is not a PNG or JPEG image.',
  TOO_BIG: 'File too large — max 4 MB.',
  WRONG_SHAPE: 'Not the LED shape — export the Canva page at 1520 × 640.',
  TOO_SMALL: 'Image is too small — export the Canva page at 1520 × 640.',
  INVALID_IMAGE: 'Unknown image slot. Reload the page and try again.',
  BAD_INPUT: 'That upload was not accepted. Pick the file again.',
};

/** Message for a failed upload. `http` 413 is the platform refusing an oversized body (the reply is not JSON). */
export function describeUpload(status: string, http?: number): string {
  if (http === 413) return UPLOAD_ERRORS.TOO_BIG;
  return UPLOAD_ERRORS[status] ?? 'Upload failed. Check the connection and try again.';
}

const NOTE_ERRORS: Record<string, string> = {
  INVALID_AWARD: 'Unknown award. Reload the page.',
  INVALID: 'That note could not be saved (max 2000 characters).',
};
export const describeNoteSave = (status: string): string =>
  NOTE_ERRORS[status] ?? 'Could not save. Check the connection and try again.';

const STAGE_ERRORS: Record<string, string> = {
  ALREADY_MOVED: 'The screen already moved — refreshed.',
  NOT_SHOWING: 'The screen already moved — refreshed.',
  NOT_ON_TITLE: 'The screen already moved — refreshed.',
  DRAW_IN_PROGRESS: 'A door prize number is waiting for the MC. Finish the draw first.',
  IMAGE_MISSING: 'That image has not been uploaded yet.',
};
export const describeStageMove = (status: string): string =>
  STAGE_ERRORS[status] ?? 'Could not change the stage. Check the connection and try again.';

/** Row label for one image slot. */
export function imageLabel(key: ImageKey): string {
  if (key === 'awards-title') return 'Awards title (opening and closing)';
  const award = AWARDS.find((a) => key.startsWith(`${a.key}-`));
  if (!award) return key;
  return `${award.label} — ${key.endsWith('-winner') ? 'winner' : 'title'}`;
}
