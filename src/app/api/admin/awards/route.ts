import { z } from 'zod';
import { ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { actorId, adminGet, adminPost } from '@/lib/routes';
import { isAwardKey, stageAwardUrl } from '@/lib/stage-awards';

type AwardState = {
  images: { key: string; object_name: string; updated_at: string }[];
  notes: { award: string; mc_note: string | null; revealed_at: string | null }[];
  stage: { award: string; revealed: boolean } | null;
};

// Images, MC notes and the step on screen, each image with its public URL.
export const GET = adminGet(async () => {
  const s = await rpc<AwardState>('award_state', { p_event: env().EVENT_ID });
  const images = s.images.map((i) => ({ ...i, url: stageAwardUrl(env().SUPABASE_URL, i.object_name) }));
  return ok('OK', { ...s, images });
});

const noteSchema = z.object({ award: z.string().refine(isAwardKey), note: z.string().max(2000) }).strict();

// { award: 'mvp', note: 'Ayu & Komang (say: Ah-yoo)' } saves the MC's note; a blank note clears it.
export const POST = adminPost(noteSchema, async ({ actor, body }) => {
  const r = await rpc<{ status: string }>('set_award_note', {
    p_event: env().EVENT_ID,
    p_award: body.award,
    p_note: body.note,
    p_actor: actorId(actor),
  });
  return ok(r.status, r);
});
