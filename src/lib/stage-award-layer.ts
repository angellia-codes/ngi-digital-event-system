import type { StageRow } from './stage';
import { IMAGE_KEYS, stageAwardUrl, type ImageKey } from './stage-awards';

/**
 * What the award layer paints next. It keeps the image already on screen until the wanted one has fully loaded, so
 * the wall never flashes black between a title and its winner. Before the first load nothing is shown. When the stage
 * leaves the award phase (`wanted` is null) the layer goes away at once.
 */
export function nextShown(shown: string | null, wanted: string | null, loaded: ReadonlySet<string>): string | null {
  if (wanted === null) return null;
  return loaded.has(wanted) ? wanted : shown;
}

/** URL of the image the stage row asks for, or null when the stage is not in the award phase. */
export function awardLayerSrc(supabaseUrl: string, row: StageRow | null): string | null {
  if (row?.phase !== 'award') return null;
  const image = row.payload.image;
  return typeof image === 'string' && image ? stageAwardUrl(supabaseUrl, image) : null;
}

export type AwardImageRow = { key: string; object_name: string; updated_at: string };

/** The images that exist, with their public URLs (for preloading on the stage laptop). Unknown keys are dropped. */
export function awardImageList(supabaseUrl: string, rows: readonly AwardImageRow[]): { key: ImageKey; url: string }[] {
  return rows
    .filter((r) => (IMAGE_KEYS as readonly string[]).includes(r.key) && typeof r.object_name === 'string' && r.object_name)
    .map((r) => ({ key: r.key as ImageKey, url: stageAwardUrl(supabaseUrl, r.object_name) }));
}
