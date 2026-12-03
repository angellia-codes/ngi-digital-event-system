import { z } from 'zod';
import { fail, guard, ok, readJson, sameOrigin } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { readStage } from '@/lib/stage-session';

// { sound: true } = the display's sound is switched on, so the admin sound board can reach the PA.
const schema = z.object({ sound: z.boolean().optional() }).strict();

export const POST = guard(async (req: Request) => {
  if (!sameOrigin(req)) return fail(403, 'BAD_ORIGIN');
  if (!(await readStage(req))) return fail(401, 'NO_SESSION');
  const body = (await readJson(req, schema)) ?? {};
  await rpc('touch_stage_heartbeat', { p_event: env().EVENT_ID, p_sound: body.sound === true });
  return ok('OK');
});
