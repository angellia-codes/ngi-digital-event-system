import { z } from 'zod';
import { ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { actorId, stationPost } from '@/lib/routes';
import { isStepKey } from '@/lib/stage-awards';

// Same contract as the admin route: `from` is the { award, revealed } this phone believes is on screen (null = not on awards).
const schema = z
  .object({
    key: z.string().refine(isStepKey).nullable(),
    reveal: z.boolean(),
    from: z.object({ award: z.string().refine(isStepKey), revealed: z.boolean() }).strict().nullable(),
  })
  .strict();

export const POST = stationPost(['mc'], schema, async ({ actor, body }) => {
  const r = await rpc<{ status: string; stage?: unknown }>('set_stage_award', {
    p_event: env().EVENT_ID,
    p_key: body.key,
    p_reveal: body.reveal,
    p_from: body.from,
    p_actor: actorId(actor),
  });
  return ok(r.status, r);
});
