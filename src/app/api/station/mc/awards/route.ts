import { ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { stationGet } from '@/lib/routes';

type AwardState = {
  images: { key: string }[];
  notes: { award: string; mc_note: string | null; revealed_at: string | null }[];
  stage: { award: string; revealed: boolean } | null;
};

// Notes, reveal marks, the step on screen and which images exist. No URLs or object names: MC phones never load the images.
export const GET = stationGet(['mc'], async () => {
  const s = await rpc<AwardState>('award_state', { p_event: env().EVENT_ID });
  return ok('OK', { notes: s.notes, stage: s.stage, images: s.images.map((i) => ({ key: i.key })) });
});
