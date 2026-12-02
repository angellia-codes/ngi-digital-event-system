import { z } from 'zod';
import { ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { actorId, adminPost } from '@/lib/routes';
import { isStepKey } from '@/lib/stage-awards';

// `from` is the { award, revealed } the caller believes is on screen (null = not on the awards). `key: null` clears the awards.
const schema = z
  .object({
    key: z.string().refine(isStepKey).nullable(),
    reveal: z.boolean(),
    from: z.object({ award: z.string().refine(isStepKey), revealed: z.boolean() }).strict().nullable(),
  })
  .strict();

export const POST = adminPost(schema, async ({ actor, body }) => {
  const r = await rpc<{ status: string }>('set_stage_award', {
    p_event: env().EVENT_ID,
    p_key: body.key,
    p_reveal: body.reveal,
    p_from: body.from,
    p_actor: actorId(actor),
  });
  return ok(r.status, r);
});
