import { fail, guard, ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { readStage } from '@/lib/stage-session';

// The latest sound-board command, for the stage display's polling fallback (Realtime is the normal path).
export const GET = guard(async (req: Request) => {
  if (!(await readStage(req))) return fail(401, 'NO_SESSION');
  const r = await rpc<{ seq: number; action: string | null; cue: string | null; age_ms: number | null }>('get_stage_sound', { p_event: env().EVENT_ID });
  return ok('OK', r);
});
