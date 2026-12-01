/**
 * The Nourish Awards shown on the stage display, in show order. The step keys must match `v_steps` in
 * `supabase/migrations/20261201000023_awards_stage.sql`. The images live in the public Supabase Storage bucket
 * `stage-awards`; each stored object name carries a random suffix, so only the database knows the current name.
 */
export const STAGE_AWARD_BUCKET = 'stage-awards';

export const AWARDS = [
  { key: 'mvp', label: 'MVP OF DEPARTMENT' },
  { key: 'social_butterfly', label: 'SOCIAL BUTTERFLY AWARD' },
  { key: 'nourish_heart', label: 'NOURISH HEART AWARD' },
  { key: 'unsung_hero', label: 'UNSUNG HERO AWARD' },
  { key: 'breakthrough', label: 'BREAKTHROUGH AWARD' },
  { key: 'google_review', label: 'MOST MENTIONED ON GOOGLE REVIEW OF THE YEAR' },
  { key: 'beoty', label: 'BEST EMPLOYEE OF THE YEAR' },
] as const;

export type AwardKey = (typeof AWARDS)[number]['key'];
export type StepKey = 'standby' | AwardKey | 'closing';

export const STEP_KEYS: readonly StepKey[] = ['standby', ...AWARDS.map((a) => a.key), 'closing'];

export type ImageKey = 'awards-title' | `${AwardKey}-title` | `${AwardKey}-winner`;

export const IMAGE_KEYS: readonly ImageKey[] = [
  'awards-title',
  ...AWARDS.flatMap((a) => [`${a.key}-title`, `${a.key}-winner`] as const),
];

export type AwardStage = { award: StepKey; revealed: boolean };

export function isStepKey(x: unknown): x is StepKey {
  return typeof x === 'string' && (STEP_KEYS as readonly string[]).includes(x);
}

export function isAwardKey(x: unknown): x is AwardKey {
  return typeof x === 'string' && AWARDS.some((a) => a.key === x);
}

/** The image the stage shows for a step: standby and closing share the title image. */
export function imageKeyFor(s: AwardStage): ImageKey {
  if (!isAwardKey(s.award)) return 'awards-title';
  return s.revealed ? `${s.award}-winner` : `${s.award}-title`;
}

/** The one big MC button for the current stage (`null` stage = nothing shown yet). `null` result = show is over. */
export function awardButton(
  s: AwardStage | null,
): { label: 'start' | 'show' | 'reveal' | 'next' | 'closing'; key: StepKey; reveal: boolean; award?: AwardKey } | null {
  if (!s) return { label: 'start', key: 'standby', reveal: false };
  if (!isStepKey(s.award)) return null; // stage data comes from the database at runtime: never guess a step
  if (s.award === 'closing') return null;
  if (isAwardKey(s.award) && !s.revealed) return { label: 'reveal', key: s.award, reveal: true, award: s.award };
  const nextKey = STEP_KEYS[STEP_KEYS.indexOf(s.award) + 1];
  if (nextKey === 'closing') return { label: 'closing', key: 'closing', reveal: false };
  return { label: s.award === 'standby' ? 'show' : 'next', key: nextKey, reveal: false, ...(isAwardKey(nextKey) ? { award: nextKey } : {}) };
}

/** Public URL of one image. `supabaseUrl` is the project URL, e.g. https://xyz.supabase.co */
export function stageAwardUrl(supabaseUrl: string, object: string): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${STAGE_AWARD_BUCKET}/${encodeURIComponent(object)}`;
}
