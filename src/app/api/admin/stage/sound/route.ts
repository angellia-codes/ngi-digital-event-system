import { z } from 'zod';
import { ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { actorId, adminGet, adminPost } from '@/lib/routes';
import { SOUND_CUE_KEYS } from '@/lib/sound-board';

// { action: 'play' | 'stop', cue } or { action: 'stop_all' }: the stage display plays it through the venue PA.
const schema = z.union([
  z.object({ action: z.enum(['play', 'stop']), cue: z.enum(SOUND_CUE_KEYS) }).strict(),
  z.object({ action: z.literal('stop_all') }).strict(),
]);

export const POST = adminPost(schema, async ({ actor, body }) => {
  const r = await rpc<{ status: string; seq?: number }>('send_stage_sound', {
    p_event: env().EVENT_ID, p_action: body.action, p_cue: 'cue' in body ? body.cue : null, p_actor: actorId(actor),
  });
  return ok(r.status, r);
});

// Whether the stage display is connected and has its sound on, and the last command sent.
export const GET = adminGet(async () => {
  const r = await rpc<Record<string, unknown>>('stage_sound_status', { p_event: env().EVENT_ID });
  return ok('OK', r);
});
