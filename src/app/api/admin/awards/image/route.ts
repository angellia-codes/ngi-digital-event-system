import { randomInt } from 'node:crypto';
import { fail, guard, ok, sameOrigin } from '@/lib/api';
import { getAdmin } from '@/lib/admin-auth';
import { db, rpc, RetryableError } from '@/lib/db';
import { env } from '@/lib/env';
import { checkStageImage, imageSize, STAGE_IMAGE_MAX_BYTES } from '@/lib/image-size';
import { actorId } from '@/lib/routes';
import { IMAGE_KEYS, STAGE_AWARD_BUCKET, stageAwardUrl } from '@/lib/stage-awards';

const randomSuffix = (): string => Array.from({ length: 8 }, () => randomInt(36).toString(36)).join('');

async function removeObject(name: string): Promise<void> {
  const { error } = await db().storage.from(STAGE_AWARD_BUCKET).remove([name]);
  if (error) console.error('award_image_remove_failed', error.message.slice(0, 120)); // never log the object name
}

// multipart: `key` (an image key) and `file` (PNG or JPEG). Stores the file under a fresh random name, points the
// database at it, then deletes the file it replaced.
export const POST = guard(async (req: Request) => {
  if (!sameOrigin(req)) return fail(403, 'BAD_ORIGIN');
  const admin = await getAdmin(req);
  if (!admin) return fail(401, 'NO_SESSION');

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, 'BAD_INPUT');
  }
  const key = form.get('key');
  const file = form.get('file');
  if (typeof key !== 'string' || !(IMAGE_KEYS as readonly string[]).includes(key) || !(file instanceof File)) {
    return fail(400, 'BAD_INPUT');
  }
  if (file.size > STAGE_IMAGE_MAX_BYTES) return ok('TOO_BIG');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = imageSize(bytes);
  const check = checkStageImage(info, bytes.length);
  if (check !== 'OK' || !info) return ok(check);

  const name = `${key}-${randomSuffix()}.${info.type === 'png' ? 'png' : 'jpg'}`;
  const { error } = await db()
    .storage.from(STAGE_AWARD_BUCKET)
    .upload(name, bytes, { contentType: info.type === 'png' ? 'image/png' : 'image/jpeg', upsert: false });
  if (error) {
    console.error('award_image_upload_failed', error.message.slice(0, 120));
    throw new RetryableError('award_image_upload');
  }

  let r: { status: string; old_object?: string | null };
  try {
    r = await rpc('set_award_image', { p_event: env().EVENT_ID, p_image_key: key, p_object: name, p_actor: actorId({ type: 'admin', email: admin.email }) });
  } catch (e) {
    await removeObject(name); // the database never learned of it
    throw e;
  }
  if (r.status !== 'OK') {
    await removeObject(name);
    return ok(r.status, r);
  }
  if (r.old_object && r.old_object !== name) await removeObject(r.old_object);
  return ok('OK', { status: 'OK', url: stageAwardUrl(env().SUPABASE_URL, name) });
});
