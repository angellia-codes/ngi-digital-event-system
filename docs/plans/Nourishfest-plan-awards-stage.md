# Nourish Awards on the Stage Display — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The MC runs the Nourish Awards from an Awards tab on the MC phone. The stage display shows each award's Canva page as an image: the title first, then the winner page on REVEAL.

**Architecture:** A new stage phase `award` whose payload names the image to show (`{award, revealed, image_key, image}`), written by one locked SQL function `set_stage_award`. Images are 15 PNGs exported from Canva, kept in a public bucket under random object names that only the database knows. The stage preloads all 15 into the browser cache and never swaps to an image before it has loaded.

**Tech Stack:** Next.js 15 (App Router) + React 19, Supabase Postgres (SQL functions, pgTAP), Supabase Storage, zod, vitest.

**Spec:** `engineering/2026-12-01-nourishfest-awards-stage-design.md` (project doc; copy to `docs/2026-12-01-nourishfest-awards-stage-design.md` in the repo in Task 1).

**Repo:** `angellia-codes/ngi-digital-event-system`, branch `feat/awards-stage` from `main`.

## Global Constraints

- Must pass a full LED rehearsal before the **6 December** code freeze. The event is 8 December.
- LED wall: **1520 × 640** px (2.375:1). The stage artboard stays 1280 × 720; the award layer is full screen above it, like the video layer.
- Show order (fixed in code): `standby`, `mvp`, `social_butterfly`, `nourish_heart`, `unsung_hero`, `breakthrough`, `google_review`, `beoty`, `closing`.
- Award labels: MVP OF DEPARTMENT · SOCIAL BUTTERFLY AWARD · NOURISH HEART AWARD · UNSUNG HERO AWARD · BREAKTHROUGH AWARD · MOST MENTIONED ON GOOGLE REVIEW OF THE YEAR · BEST EMPLOYEE OF THE YEAR.
- 15 image keys: `awards-title`, plus `{award}-title` and `{award}-winner` for the 7 awards. `standby` and `closing` both show `awards-title`.
- Upload check: PNG or JPEG, aspect ratio 2.375 ± 1%, width ≥ 1278 px, **≤ 4 MB**. The spec says 5 MB; it is lowered to 4 MB because a Vercel function rejects request bodies over 4.5 MB.
- No winner name or winner image may reach the stage before REVEAL. `stage_state` is publicly readable, so before REVEAL its payload may only carry the title image's key and object name.
- The award takes the screen from a background video. A live draw (status `drawn`) blocks the award with `DRAW_IN_PROGRESS`. A prize intro or draw may take the screen from an award.
- No sound on the stage for the awards.
- MC UI strings go in `src/lib/i18n/strings.ts`, in both `id` and `en` (ID is the default). Admin copy is English, like the other admin pages.
- Every SQL function ends the migration with `select public.lock_down_public();`.

## Review Focus

1. **Stage reloaded or reconnecting on a title step:** it must come back on the title, never flash the winner. Tested in Task 2 (payload before reveal holds the title image only) and Task 4 (the layer keeps the previous image until the next one has loaded).
2. **Two MC phones, or one phone retrying after a timeout:** they must never skip an award or reveal twice. Tested in Task 2 (`ALREADY_MOVED` on a stale `from`).
3. **An image replaced while it is on screen:** the stage must swap to the new file without the MC tapping anything. Tested in Task 2 (`set_award_image` rewrites the payload and bumps `rev` when that key is on screen).
4. **A winner image missing when the MC taps REVEAL:** the tap must be refused with a clear message, not show a blank screen. Tested in Task 2 (`IMAGE_MISSING`) and Task 5 (notice text).
5. **A Canva export a few pixels off, or the wrong page size, uploaded on the night:** the first is accepted, the second is refused with a reason. Tested in Task 3 (shape tests).

---

## File map

| File | Responsibility |
|---|---|
| `src/lib/stage-awards.ts` (new) | Fixed step list, image keys, `imageKeyFor`, `awardButton`, storage URL builder |
| `src/lib/image-size.ts` (new) | Read PNG/JPEG pixel size from bytes; shape check |
| `supabase/migrations/20261201000023_awards_stage.sql` (new) | Bucket, tables, phase + rundown kind, SQL functions, reset/go-live |
| `supabase/tests/database/012_awards_stage.test.sql` (new) | pgTAP for the migration |
| `src/lib/stage.ts` | `award` phase, payload fields |
| `src/lib/use-stage-awards.ts` (new) | Stage-side preload of the 15 images |
| `src/components/stage/StageAward.tsx` (new) | Full-screen image layer with crossfade and keep-until-loaded |
| `src/app/stage/StageClient.tsx` | Mount the layer and the "Awards n/15" counter |
| `src/app/api/stage/awards/route.ts` (new) | Stage session → list of 15 image URLs |
| `src/app/api/station/mc/award/route.ts`, `.../mc/awards/route.ts` (new) | MC write / read |
| `src/components/mc/AwardsTab.tsx` (new), `src/app/station/mc/page.tsx` | MC tab |
| `src/app/api/admin/awards/route.ts`, `.../awards/image/route.ts`, `.../awards/stage/route.ts` (new) | Admin read, note save, upload, stage controls |
| `src/components/admin/AwardsAdmin.tsx` (new), `src/app/admin/(console)/awards/page.tsx` (new), `AdminNav.tsx` | Admin page |
| `RundownEditor.tsx`, `src/app/api/admin/rundown/route.ts`, `RundownTab.tsx`, `CueCardPrint.tsx` | `awards` segment kind |
| `docs/runbooks/event-day.md`, `docs/runbooks/stage-setup.md` | Run sheet changes |

---

### Task 0: Stage images from the Canva deck (Claude, Canva tools — not code)

Can run in parallel with Tasks 1–3. Uploading the images waits for Task 3.

**Source:** Canva design `DAHbO_bEcmA` ("Nourish Awards 2026"). Pages 3–9 are the awards in show order; page 10 is the NOURISH AWARDS 2026 title. Pages 1–2 are not used.

- [ ] **Step 1:** Duplicate pages 3–9 and move the copies to the end, after a new page reading "STAGE TITLES — do not present". On each copy, delete the photo(s), names, outlet/department lines and the WINNER/WINNERS/BOH/FOH labels. Keep the title text and background exactly as they are. Leave Angel's pages 1–10 unchanged.
- [ ] **Step 2:** Check the thumbnail of each copy: only the background and title text are visible.
- [ ] **Step 3:** Export PNGs at 1520 px wide: page 10 → `awards-title.png`, pages 3–9 → `{award}-winner.png`, the 7 copies → `{award}-title.png`. Award keys in page order: `mvp`, `social_butterfly`, `nourish_heart`, `unsung_hero`, `breakthrough`, `google_review`, `beoty`. Confirm the actual page order in the deck before naming.
- [ ] **Step 4:** Verify with `python3 -c "from PIL import Image; ..."` or `file *.png`: 15 files, each 1520 × 640 (± a few px), each under 4 MB. Open each winner image and check that the names match the deck text.
- [ ] **Step 5:** Send the 15 PNGs to Angel for a glance, and keep them for upload in Task 8.

---

### Task 1: Award list and step logic

**Files:**
- Create: `src/lib/stage-awards.ts`
- Test: `tests/unit/stage-awards.test.ts`
- Copy: spec → `docs/2026-12-01-nourishfest-awards-stage-design.md`; this plan → `docs/plans/Nourishfest-plan-awards-stage.md`

**Interfaces:**
- Produces:
  - `AWARDS: readonly { key: AwardKey; label: string }[]` (7, show order)
  - `STEP_KEYS: readonly StepKey[]` (`'standby'`, …awards, `'closing'`)
  - `type AwardKey`, `type StepKey`, `type ImageKey`, `IMAGE_KEYS: readonly ImageKey[]` (15)
  - `type AwardStage = { award: StepKey; revealed: boolean }`
  - `imageKeyFor(s: AwardStage): ImageKey`
  - `awardButton(s: AwardStage | null): { label: 'start' | 'show' | 'reveal' | 'next' | 'closing'; key: StepKey; reveal: boolean; award?: AwardKey } | null`
  - `isAwardKey(x: unknown): x is AwardKey`, `isStepKey(x: unknown): x is StepKey`
  - `STAGE_AWARD_BUCKET = 'stage-awards'`, `stageAwardUrl(supabaseUrl: string, object: string): string`

- [ ] **Step 1: Write the failing tests**

```ts
describe('stage awards', () => {
  it('lists the steps in show order', () => {
    expect(STEP_KEYS).toEqual(['standby','mvp','social_butterfly','nourish_heart','unsung_hero','breakthrough','google_review','beoty','closing']);
    expect(AWARDS.find((a) => a.key === 'google_review')?.label).toBe('MOST MENTIONED ON GOOGLE REVIEW OF THE YEAR');
  });
  it('has 15 unique image keys', () => {
    expect(IMAGE_KEYS).toHaveLength(15);
    expect(new Set(IMAGE_KEYS).size).toBe(15);
    expect(IMAGE_KEYS).toContain('awards-title');
    expect(IMAGE_KEYS).toContain('beoty-winner');
  });
  it('maps a stage step to its image', () => {
    expect(imageKeyFor({ award: 'standby', revealed: false })).toBe('awards-title');
    expect(imageKeyFor({ award: 'closing', revealed: false })).toBe('awards-title');
    expect(imageKeyFor({ award: 'mvp', revealed: false })).toBe('mvp-title');
    expect(imageKeyFor({ award: 'mvp', revealed: true })).toBe('mvp-winner');
  });
  it('picks the one big MC button', () => {
    expect(awardButton(null)).toMatchObject({ label: 'start', key: 'standby', reveal: false });
    expect(awardButton({ award: 'standby', revealed: false })).toMatchObject({ label: 'show', key: 'mvp', reveal: false });
    expect(awardButton({ award: 'mvp', revealed: false })).toMatchObject({ label: 'reveal', key: 'mvp', reveal: true });
    expect(awardButton({ award: 'mvp', revealed: true })).toMatchObject({ label: 'next', key: 'social_butterfly', reveal: false });
    expect(awardButton({ award: 'beoty', revealed: true })).toMatchObject({ label: 'closing', key: 'closing', reveal: false });
    expect(awardButton({ award: 'closing', revealed: false })).toBeNull();
  });
  it('matches the keys the database accepts', () => {
    const sql = readFileSync('supabase/migrations/20261201000023_awards_stage.sql', 'utf8');
    const list = sql.match(/v_steps text\[\] := array\[([^\]]*)\]/)?.[1] ?? '';
    expect(list.split(',').map((s) => s.trim().replace(/'/g, ''))).toEqual([...STEP_KEYS]);
  });
  it('builds the public storage URL', () => {
    expect(stageAwardUrl('https://x.supabase.co/', 'mvp-title-ab12cd34.png'))
      .toBe('https://x.supabase.co/storage/v1/object/public/stage-awards/mvp-title-ab12cd34.png');
  });
});
```

The "matches the keys the database accepts" test fails until Task 2 creates the migration. Mark it `it.skip` here and unskip it in Task 2.

- [ ] **Step 2:** Run `npx vitest run tests/unit/stage-awards.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `src/lib/stage-awards.ts`, following the shape of `src/lib/stage-videos.ts`. The `awardButton` order comes from `STEP_KEYS`; `standby` and `closing` never take `reveal`.
- [ ] **Step 4:** Run the test again. Expected: PASS (5 passed, 1 skipped).
- [ ] **Step 5:** Commit: `feat(awards): award steps, image keys and MC button logic`

---

### Task 2: Database — bucket, tables, `award` phase and functions

**Files:**
- Create: `supabase/migrations/20261201000023_awards_stage.sql`
- Create: `supabase/tests/database/012_awards_stage.test.sql`
- Modify: `tests/unit/stage-awards.test.ts` (unskip the DB key test)

**Interfaces:**
- Consumes: step keys from Task 1 (the migration declares `v_steps text[] := array['standby', …, 'closing']` inside `set_stage_award`, in exactly that order).
- Produces (SQL, all `security definer`):
  - `set_stage_award(p_event uuid, p_key text, p_reveal boolean, p_from jsonb, p_actor text) returns jsonb` → `{status, stage}`. `status` ∈ `OK`, `ALREADY_MOVED`, `INVALID_AWARD`, `DRAW_IN_PROGRESS`, `NOT_SHOWING`, `IMAGE_MISSING`, `NOT_ON_TITLE`. `stage` = the current `{award, revealed}` or `null`.
  - `set_award_image(p_event uuid, p_image_key text, p_object text, p_actor text) returns jsonb` → `{status, old_object}`; status `OK` | `INVALID_IMAGE`.
  - `set_award_note(p_event uuid, p_award text, p_note text, p_actor text) returns jsonb` → `{status}`; note ≤ 2000 chars, empty → null.
  - `award_state(p_event uuid) returns jsonb` → `{images: [{key, object_name, updated_at}], notes: [{award, mc_note, revealed_at}], stage: {award, revealed} | null}`.
  - Stage payload in phase `award`: `{award, revealed, image_key, image}` (`image` = object name).

**Migration contents (decisions the implementer can't make alone):**
- Storage bucket `stage-awards`: public, `file_size_limit` 4194304, mime `image/png`, `image/jpeg`; no policies. Same insert as `stage-videos` in migration 20.
- Table `stage_award_images (event_id uuid references events, image_key text, object_name text not null, updated_at timestamptz default now(), updated_by text, primary key (event_id, image_key))`.
- Table `stage_award_notes (event_id uuid references events, award_key text, mc_note text check (length(mc_note) <= 2000), revealed_at timestamptz, primary key (event_id, award_key))`.
- Widen `stage_state_phase_check` to add `'award'`. Widen the `rundown_segments` `kind` check to `('normal','door_prize','awards')`. Re-create `admin_save_segment` (latest in migration 19) with `'awards'` accepted; prize ids are still only allowed for `door_prize`.
- `set_stage_award` rules:
  - Lock with `pg_advisory_xact_lock(hashtextextended('draw:' || p_event::text, 0))`.
  - Current = `{award, revealed}` from the payload when phase = `award`, else null. If `p_from` (compared on `award` and `revealed`) differs from current → `ALREADY_MOVED`, no change.
  - `p_key` null → clear: `NOT_SHOWING` unless phase = `award`; otherwise `stage_write(…'idle','{}')`.
  - `p_key` not in `v_steps` → `INVALID_AWARD`. A `drawn` draw → `DRAW_IN_PROGRESS`.
  - `p_reveal` true: only for one of the 7 awards and only when current = `{p_key, false}`, else `NOT_ON_TITLE`; needs a `{award}-winner` image row, else `IMAGE_MISSING`; sets `revealed_at` if null (upsert the notes row).
  - `p_reveal` false: image = `{award}-title` row, falling back to `awards-title`; `standby`/`closing` use `awards-title`; no row at all → `IMAGE_MISSING`.
  - Write `stage_write(p_event, 'award', {award, revealed, image_key, image})`. Audit `stage_award`, `stage_award_reveal` or `stage_award_clear` with `{award}`.
- `set_award_image`: key must be in the 15 (`INVALID_IMAGE` otherwise); upsert the row; return the previous object name. If phase = `award` and `payload->>'image_key'` = this key, re-write the payload with the new object (this bumps `rev`). Audit `award_image`.
- `reset_rehearsal_data` (latest in migration 19) and `go_live` (migration 1101000006): re-create them, unchanged except for `update stage_award_notes set revealed_at = null where event_id = p_event`. Images and notes stay.

- [ ] **Step 1: Write the pgTAP test** `012_awards_stage.test.sql`, using the event/guest/prize fixture from `011_stage_video.test.sql`. Assertions (exact messages are up to you):
  - `set_stage_award(e,'standby',false,null,'mc')` with no images → `IMAGE_MISSING`; the stage stays idle.
  - After inserting images via `set_award_image` for `awards-title`, `mvp-title` and `mvp-winner`: standby → `OK`, phase `award`, `payload->>'image_key'` = `awards-title`.
  - Show `mvp` with `from {standby,false}` → `OK`; the payload contains `mvp-title`'s object and **does not** contain the `mvp-winner` object name anywhere (`payload::text not like '%' || winner_object || '%'`).
  - A second call with the stale `from {standby,false}` → `ALREADY_MOVED`, still on `mvp` title, `stage` returned = `{"award":"mvp","revealed":false}`.
  - Reveal `mvp` with `from {mvp,false}` → `OK`, `revealed` true, `image_key` `mvp-winner`, `revealed_at` set. Reveal again with `from {mvp,true}` → `NOT_ON_TITLE`.
  - Reveal `social_butterfly` with no winner image → `IMAGE_MISSING`.
  - `nourish_heart` title with no `nourish_heart-title` row → falls back to `awards-title`.
  - Reveal `standby` → `NOT_ON_TITLE`; unknown key `karaoke` → `INVALID_AWARD`.
  - `set_award_image(e,'mvp-winner','new.png','admin')` while `mvp-winner` is on screen → payload `image` = `new.png` and `rev` increased; returns `old_object`.
  - `set_award_image` with `'nope-title'` → `INVALID_IMAGE`.
  - A video playing → showing an award replaces it (phase `award`). A draw row with status `drawn` → `DRAW_IN_PROGRESS`. `set_stage(e,'intro',prize,'mc')` while on an award → `OK` (the prize takes the screen).
  - Clear from a stale `from` → `ALREADY_MOVED`; clear when not on awards (`from null`) → `NOT_SHOWING`; clear correctly → idle.
  - `award_state` returns 3+ images, the notes, and `stage`.
  - `admin_save_segment` accepts `kind 'awards'`.
  - `reset_rehearsal_data` clears `revealed_at` and keeps images and notes.
  - Audit rows exist for `stage_award`, `stage_award_reveal`, `stage_award_clear`, `award_image`.
- [ ] **Step 2:** Run `/home/claude/pgtest.sh` (local PostgreSQL 16 + pgTAP stand-in for the Supabase stack; Docker images cannot be pulled here). Expected: 012 FAILS (functions missing).
- [ ] **Step 3:** Write the migration as specified above.
- [ ] **Step 4:** Run `/home/claude/pgtest.sh`. Expected: all files PASS, including the existing ones unchanged.
- [ ] **Step 5:** Unskip the DB key test in `tests/unit/stage-awards.test.ts`; run `npm run test:unit`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat(awards): award stage phase, images, notes and set_stage_award`

---

### Task 3: Image upload and admin API

**Files:**
- Create: `src/lib/image-size.ts`, `tests/unit/image-size.test.ts`
- Create: `src/app/api/admin/awards/route.ts` (GET state, POST note)
- Create: `src/app/api/admin/awards/image/route.ts` (POST multipart)
- Create: `src/app/api/admin/awards/stage/route.ts` (POST stage control, admin)

**Interfaces:**
- Consumes: `IMAGE_KEYS`, `isAwardKey`, `isStepKey`, `STAGE_AWARD_BUCKET` (Task 1); `award_state`, `set_award_image`, `set_award_note`, `set_stage_award` (Task 2).
- Produces:
  - `imageSize(bytes: Uint8Array): { type: 'png' | 'jpeg'; width: number; height: number } | null`
  - `checkStageImage(size: { width: number; height: number } | null, bytes: number): 'OK' | 'NOT_IMAGE' | 'TOO_BIG' | 'WRONG_SHAPE' | 'TOO_SMALL'`
  - `GET /api/admin/awards` → `award_state` result, each image with `url` added.
  - `POST /api/admin/awards` `{ award: AwardKey, note: string }` → `set_award_note`.
  - `POST /api/admin/awards/image` form fields `key` (ImageKey) and `file` → `{ status, url? }`.
  - `POST /api/admin/awards/stage` `{ key: StepKey | null, reveal: boolean, from: AwardStage | null }` → `set_stage_award`.

- [ ] **Step 1: Write the failing tests** (build PNG/JPEG headers as byte fixtures in the test):
  - a PNG IHDR with 1520 × 640 → `{type:'png', width:1520, height:640}`
  - a minimal JPEG with an SOF0 marker at 1278 × 538 → `{type:'jpeg', width:1278, height:538}`
  - random bytes → `null`
  - `checkStageImage({width:1520,height:640}, 2_000_000)` → `'OK'`; `(1278×538)` → `'OK'`; `(1522×640)` → `'OK'`
  - `(1920×1080)` → `'WRONG_SHAPE'`; `(1000×421)` → `'TOO_SMALL'`; `(1520×640, 4_194_305)` → `'TOO_BIG'`; `null` → `'NOT_IMAGE'`
- [ ] **Step 2:** Run `npx vitest run tests/unit/image-size.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/lib/image-size.ts`. PNG: signature plus IHDR width/height at bytes 16–23. JPEG: walk the markers to the first SOF0–SOF3 and read height then width. Shape: `Math.abs(w / h - 2.375) / 2.375 <= 0.01`; minimum width 1278; maximum 4 194 304 bytes.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Implement the three admin routes.
  - The upload route can't use `adminPost` (it reads `req.formData()`), so wrap it with `guard` + `sameOrigin` + `getAdmin` from `src/lib/api.ts` / `admin-auth.ts`.
  - Object name: `${key}-${8 random base36 chars}.${png|jpg}`. Upload with `db().storage.from(STAGE_AWARD_BUCKET).upload(name, bytes, { contentType, upsert: false })`, then `rpc('set_award_image', …)`, then remove `old_object` (a failure there is ignored and logged without arguments).
  - Error statuses come back to the client as `ok(status, …)` the way other routes do.
- [ ] **Step 6:** Run `npm run test:unit && npm run lint && npx tsc --noEmit`. Expected: all clean.
- [ ] **Step 7:** Commit: `feat(awards): admin API and stage image upload`

---

### Task 4: Stage display — award layer and preload

**Files:**
- Modify: `src/lib/stage.ts` (`StagePhase` + `PHASES` gain `'award'`; `StagePayload` gains `award?: string; revealed?: boolean; image_key?: string; image?: string`)
- Create: `src/lib/use-stage-awards.ts`
- Create: `src/components/stage/StageAward.tsx`
- Create: `src/app/api/stage/awards/route.ts`
- Modify: `src/app/stage/StageClient.tsx`, stage CSS (same file as `.stage__video`)
- Test: `tests/unit/stage.test.ts` (add cases), `tests/unit/stage-award-layer.test.ts`

**Interfaces:**
- Consumes: `stageAwardUrl`, `IMAGE_KEYS` (Task 1); `award_state` (Task 2).
- Produces:
  - `GET /api/stage/awards` (stage session via `readStage`, 401 otherwise) → `{ images: { key: ImageKey; url: string }[] }` (only rows that exist).
  - `useStageAwards(): { ready: number; total: number; source(url: string): string }`. Fetches `/api/stage/awards` on mount and every 60 s, and caches each URL in Cache Storage `nf-stage-awards-v1` like `useStageVideos`. Object names change on replace, so no cache bump is needed.
  - `nextShown(shown: string | null, wanted: string | null, loaded: ReadonlySet<string>): string | null` (pure, exported from `StageAward.tsx` or a small `src/lib/stage-award-layer.ts`)
  - `<StageAward src={string | null} reduce={boolean} source={(url) => string} />`

- [ ] **Step 1: Write the failing tests**
  - `parseRow({rev:1, phase:'award', payload:{award:'mvp', revealed:false, image_key:'mvp-title', image:'mvp-title-x.png'}, options:{}})` → phase `'award'` and the payload passes through.
  - `nextShown(null, 'a.png', new Set())` → `null` (nothing shown until loaded)
  - `nextShown('a.png', 'b.png', new Set(['a.png']))` → `'a.png'` (keeps the title while the winner loads)
  - `nextShown('a.png', 'b.png', new Set(['a.png','b.png']))` → `'b.png'`
  - `nextShown('b.png', null, new Set(['b.png']))` → `null` (phase left `award`: the layer goes away at once)
- [ ] **Step 2:** Run `npx vitest run tests/unit/stage.test.ts tests/unit/stage-award-layer.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
  - `StageClient` passes `src = row?.phase === 'award' && row.payload.image ? stageAwardUrl(cfg.url, row.payload.image) : null`.
  - The layer is `position: fixed; inset: 0; background: #000; z-index` above `.stage__fit` and the video layer, with `object-fit: contain` images.
  - It holds two `<img>` elements and crossfades the new one in over 600 ms. When `reduce` is set (`reduce_effects` or `safe_mode`), it cuts instantly.
  - It loads the wanted URL with `new Image()`; on error it keeps the current one and retries on the next `rev`.
  - Add an "Awards {ready}/{total}" button next to the videos counter. New string keys `stage.awards` and `stage.awards_reload` go in both languages.
- [ ] **Step 4:** Run `npm run test:unit`. Expected: PASS.
- [ ] **Step 5:** Run `npm run dev` with the local Supabase, upload two test images through Task 3's route (or `curl`), and drive the phases with `psql` calls to `set_stage_award`. Check: the title shows; on reveal the winner crossfades in; reloading `/stage` on a title step never shows the winner; in a 16:9 browser window the image is letterboxed.
- [ ] **Step 6:** Commit: `feat(awards): stage award layer with preload and keep-until-loaded`

---

### Task 5: MC Awards tab

**Files:**
- Create: `src/app/api/station/mc/award/route.ts`, `src/app/api/station/mc/awards/route.ts`
- Create: `src/components/mc/AwardsTab.tsx`
- Modify: `src/app/station/mc/page.tsx` (tab `awards`; auto-switch when the current segment kind is `awards`), `src/lib/mc.ts` (segment `kind` type gains `'awards'`), `src/lib/i18n/strings.ts`, `src/styles/mc.css`
- Test: `tests/unit/mc.test.ts` (kind type), `tests/unit/strings.test.ts` (existing parity tests cover the new keys)

**Interfaces:**
- Consumes: `awardButton`, `AWARDS`, `STEP_KEYS`, `type AwardStage` (Task 1); `set_stage_award`, `award_state` (Task 2).
- Produces:
  - `POST /api/station/mc/award`: `stationPost(['mc'], …)`, body `{ key: StepKey | null, reveal: boolean, from: { award: StepKey; revealed: boolean } | null }` (zod: `z.enum(STEP_KEYS)`) → `ok(status, { stage })`.
  - `GET /api/station/mc/awards`: `stationGet(['mc'], …)` → `{ notes, stage, images: { key }[] }` (no URLs on the MC side).

- [ ] **Step 1: Write the failing test** in `tests/unit/mc.test.ts`: a state with the current segment `kind: 'awards'` is accepted by `currentSegment`, and `kind` narrows to `'awards'`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/mc.test.ts`. Expected: FAIL (type or parse error).
- [ ] **Step 3:** Implement the routes and the tab. Tab behaviour, from spec §7:
  - It polls `/api/station/mc/awards` every 2 s while mounted, keeps the last good state and shows the existing offline banner.
  - **Status line:** Standby / `<label>` — judul / `<label>` — pemenang tampil / Closing / "Layar tidak sedang di Awards".
  - **Step list:** label, ✅ when `revealed_at` is set, and `mc_note`, expanded for the current award.
  - **Big button** from `awardButton(stage)`. Label keys: `mc.award_start` "MULAI AWARDS", `mc.award_show` "TAMPILKAN: {award}", `mc.award_reveal` "REVEAL", `mc.award_next` "BERIKUTNYA: {award}", `mc.award_closing` "CLOSING", `mc.award_done` "Selesai". The REVEAL style is gold and the largest.
  - **Tap an award row:** confirm "Tampilkan judul award ini?", then POST `{key, reveal:false, from: stage}`.
  - **CLEAR STAGE:** confirm, then POST `{key:null, reveal:false, from: stage}`.
  - **Notices:** `ALREADY_MOVED` → refresh plus notice `mc.award_moved`; `DRAW_IN_PROGRESS` → `mc.award_draw_live`; `IMAGE_MISSING` → `mc.award_image_missing` "Gambar belum diunggah — hubungi admin".
  - The button is disabled while a request is in flight.
- [ ] **Step 4:** Run `npm run test:unit && npm run lint && npx tsc --noEmit`. Expected: clean.
- [ ] **Step 5:** On a phone-width browser, log in with the MC PIN and run standby → MVP title → reveal → next with two tabs open. The second tab gets the moved notice and refreshes.
- [ ] **Step 6:** Commit: `feat(awards): MC Awards tab`

---

### Task 6: Admin Awards page, rundown kind, cue card

**Files:**
- Create: `src/app/admin/(console)/awards/page.tsx`, `src/components/admin/AwardsAdmin.tsx`
- Modify: `src/components/admin/AdminNav.tsx` (link "Awards" after "Stage videos"), `src/components/admin/RundownEditor.tsx` (option `awards`, badge), `src/app/api/admin/rundown/route.ts` (`kind: z.enum(['normal','door_prize','awards'])`), `src/components/mc/RundownTab.tsx` (badge `mc.awards`), `src/components/admin/CueCardPrint.tsx` and the cue-card page loader (print each award's `mc_note` under an `awards` segment)
- Test: `tests/unit/admin-mc-text.test.ts` or the nearest existing admin-text test, for any new admin text helper

**Interfaces:**
- Consumes: the Task 3 admin routes; `AWARDS`, `STEP_KEYS`, `IMAGE_KEYS`, `awardButton` (Task 1).

- [ ] **Step 1:** Page copy: "Nourish Awards — stage images and MC notes. Images must be the LED shape (1520 × 640), PNG or JPEG, up to 4 MB. Replacing an image that is on screen updates the stage straight away."
- [ ] **Step 2:** `AwardsAdmin` sections:
  - **Images:** 8 rows (`awards-title`, then per award the title and winner). Each shows a thumbnail (or "missing" in red), the upload time and a Replace file input. Upload errors are shown in plain words per status (`WRONG_SHAPE` → "Not the LED shape — export the Canva page at 1520 × 640").
  - **MC notes:** a textarea per award with Save.
  - **Stage:** the current step, plus the same big button, row taps and CLEAR as the MC tab, through `/api/admin/awards/stage`. Reuse the button logic from `awardButton`; the components can be shared with `AwardsTab` if that stays simple.
- [ ] **Step 3:** Run `npm run test:unit && npm run lint && npx tsc --noEmit && npm run build`. Expected: clean.
- [ ] **Step 4:** In the browser: upload one valid and one 16:9 image (refused with the message); save a note and see it on the MC tab; add an `awards` rundown segment, make it current, and check that the MC phone switches to the Awards tab; print preview of the cue card shows the notes.
- [ ] **Step 5:** Commit: `feat(awards): admin Awards page, awards rundown segment, cue card notes`

---

### Task 7: Runbooks

**Files:** `docs/runbooks/event-day.md`, `docs/runbooks/stage-setup.md` (and `rehearsal-2.md` if it lists stage checks)

- [ ] **Step 1:** Replace the Canva-laptop steps for the awards with the sequence from spec §3:
  1. The MC or admin puts the stage on standby before the opener ends.
  2. The LED vendor plays the opener from the flashdisk, then switches back to the stage laptop.
  3. The MC runs SHOW / REVEAL / NEXT, then CLOSING, then CLEAR STAGE.

  Add the fallback (Canva deck or PowerPoint backup on a laptop) and the stage-laptop check that the "Awards 15/15" counter is complete.
- [ ] **Step 2:** Commit: `docs(awards): run sheet for the awards on the stage display`

---

### Task 8: Load the images and rehearse (before 6 Dec)

- [ ] **Step 1:** Deploy the branch to the Vercel preview and run the migration on the rehearsal database (`npm run db:push`).
- [ ] **Step 2:** Upload the 15 PNGs from Task 0 through `/admin/awards`. Every row shows a thumbnail and no row says "missing".
- [ ] **Step 3:** Open `/stage` on the stage laptop. The counter reads "Awards 15/15".
- [ ] **Step 4:** Run the full sequence from standby to clear on two MC phones. Check:
  - no winner shows before REVEAL;
  - reloading the stage on a title step does not show the winner;
  - replacing one winner image while it is on screen updates the stage;
  - with one phone in airplane mode, the other carries on;
  - a door prize intro over an award works.
- [ ] **Step 5:** On the LED (with the vendor): the flashdisk opener hand-over, then the smallest text (MVP outlet lines) read from the back of the room.
- [ ] **Step 6:** Rehearsal reset. `revealed_at` is cleared, and images and notes remain. Merge to `main` before the freeze.
