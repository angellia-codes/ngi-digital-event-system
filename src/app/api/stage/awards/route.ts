import { fail, guard, ok } from '@/lib/api';
import { rpc } from '@/lib/db';
import { env } from '@/lib/env';
import { awardImageList, type AwardImageRow } from '@/lib/stage-award-layer';
import { readStage } from '@/lib/stage-session';

// Every award image that exists, winners included, so the stage laptop can store them before the show.
// Winner URLs must stay behind the stage session: never return them from a public route.
export const GET = guard(async (req: Request) => {
  if (!(await readStage(req))) return fail(401, 'NO_SESSION');
  const s = await rpc<{ images: AwardImageRow[] }>('award_state', { p_event: env().EVENT_ID });
  return ok('OK', { images: awardImageList(env().SUPABASE_URL, s.images ?? []) });
});
