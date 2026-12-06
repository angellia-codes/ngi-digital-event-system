# Neon Dancer Stage Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the neon dancer clip to Admin → Stage videos as a ninth, seamless, 1520×640 loop.

**Architecture:** An ffmpeg recipe turns the 1920×1080 source into a 1520×640 crossfaded loop. The app gets one new entry in `STAGE_VIDEOS`, plus a migration that widens `set_stage_video`'s key list. This is the same pattern as PR #8.

**Tech Stack:** ffmpeg, Python (numpy/PIL) for checks; Next.js/TypeScript, vitest; Supabase Postgres (pgTAP tests).

**Spec:** `docs/superpowers/specs/2026-12-06-stage-video-neon-dancer-design.md`

## Global Constraints
- Output file name: `nf26-neon-dancer.mp4`. Key: `neon_dancer`. Label: `Neon Dancer`. Ninth entry, after `bod_made`.
- Video: 1520×640, 30 fps, H.264 yuv420p, no audio track, `+faststart`, < 50 MB.
- Framing: scale to 1520 wide (→ 1520×855), crop 1520×640 at y = 150.
- Seam: the last 0.5 s (15 frames) crossfades into the first 0.5 s; length = 6.9 − 0.5 = 6.4 s (192 frames).
- Migration: `supabase/migrations/20261206000025_stage_video_dancer.sql`, `create or replace` only; the body is identical to `20261130000022` except for the key list, then `select public.lock_down_public();`.
- Apply the migration only on Angel's "apply migration"; merge only on "merge".

## Review Focus
1. The crossfade frame count must be exact. An off-by-one leaves a doubled or skipped frame at the join, so the seam check compares the step across the join with the median step.
2. The unit test that reads the SQL list must point at the new migration file, or it silently keeps checking the 8-key file.
3. Every "8/8" or "eight" in the runbooks needs updating; the counter on screen reads 9.
4. The source has a `data` stream; the output must carry video only (`-map 0:v:0 -an -dn`).
5. Determinism: running the recipe again gives identical frames. It is a pure ffmpeg filter graph, so check by md5 of the decoded frames.

---

### Task 1: Build and check the loop

**Files:**
- Create: `/home/claude/nf26-neoncity/dancer/build.sh` (recipe), `/home/claude/nf26-neoncity/dancer/check_loop.py` (checks)
- Output: `/mnt/user-data/outputs/nf26-neon-dancer.mp4`

- [ ] **Step 1: Write `check_loop.py FILE`.** It decodes every frame with ffmpeg to grey, then asserts:
  - 1520×640, 30 fps, 192 ± 1 frames, no audio stream;
  - seam step `|last − first|` ≤ 1.5 × the median consecutive step;
  - top 4-px rows and bottom 4-px rows: report the bright-pixel ratio, as information for the head/feet check.

  Run it on the source. Expected: FAIL on size and on the seam (its seam step is 17.1, far above the median).
- [ ] **Step 2: Write `build.sh SRC OUT`.**
  - Base: `[0:v]fps=30,scale=1520:-2:flags=lanczos,crop=1520:640:0:150,setsar=1,split=2[a][b]`.
  - Body: `[a]trim=start_frame=15:end_frame=192,setpts=PTS-STARTPTS[body]`.
  - Tail: `[b]trim=start_frame=192:end_frame=207,setpts=PTS-STARTPTS[tail]`.
  - Head: the first 15 frames, taken from a third split.
  - Join: `xfade` of tail→head over 15 frames, built as a blend of `tail` and `head` with alpha `n/15`.
  - Output: concat `[body][joined]`.
  - Encode: `libx264 -crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart -an -dn`.

  How it loops: the output is source frames 15…191 followed by the 15 blended frames, which end on source frame 14. The next play then starts at source frame 15, so playback is continuous.
- [ ] **Step 3: Run the build, then the check.** Expected: PASS. Also look at a contact sheet (fps=2) and at the 4 frames around the join.
- [ ] **Step 4: Determinism.** Build twice and compare `ffmpeg -f framemd5` output. Expected: identical.
- [ ] **Step 5: Send the file and a contact sheet to Angel.** Commit `build.sh` and `check_loop.py` in nf26-neoncity on branch `neon-dancer`.

### Task 2: App, database, runbooks

**Files:**
- Modify: `src/lib/stage-videos.ts`, `tests/unit/stage-videos.test.ts`, `supabase/tests/database/011_stage_video.test.sql`, `docs/runbooks/stage-setup.md`, `docs/runbooks/event-day.md`
- Create: `supabase/migrations/20261206000025_stage_video_dancer.sql`

**Interfaces:** Produces `STAGE_VIDEOS[8] = { key: 'neon_dancer', label: 'Neon Dancer', file: 'nf26-neon-dancer.mp4' }`. The key list in `set_stage_video` must equal `STAGE_VIDEO_KEYS`.

- [ ] **Step 1: Unit test first.**
  - Rename the test to "lists the nine loops"; the key list ends `…'bod_made', 'neon_dancer'`; the unique file count is 9.
  - The SQL path becomes `20261206000025_stage_video_dancer.sql`.
  - Add `expect(stageVideo('neon_dancer')?.file).toBe('nf26-neon-dancer.mp4')`.

  Run `npx vitest run tests/unit/stage-videos.test.ts`. Expected: FAIL (missing key, missing file).
- [ ] **Step 2: Add the migration and the list entry.** Update the header comment in `stage-videos.ts` to name the new migration. Run vitest. Expected: PASS.
- [ ] **Step 3: DB test.**
  - Add two cases after `bod_made`: play `neon_dancer` → OK; it is on screen. Plan 26 → 28.
  - Run the migration body plus these checks on the project DB inside a rolled-back DO block, as was done for PR #8. Expected: all pass; nothing persists (`set_stage_video` still rejects `neon_dancer` afterwards).
- [ ] **Step 4: Runbooks.**
  - `stage-setup.md`: add the table row "Neon Dancer | `nf26-neon-dancer.mp4`"; "eight" → "nine"; every "8/8" → "9/9".
  - `stage-setup.md` line 91, new text: "To replace a file, upload it under a new name (e.g. `-v2`) and ask for the app to point at it; a same-name upload can keep playing the old copy from the laptop and CDN caches."
  - `event-day.md`: "Videos 8/8 ready" → "Videos 9/9 ready".
- [ ] **Step 5: Full checks.** Run `npx vitest run`, `npx tsc --noEmit`, `npx eslint` on the changed files. Expected: all green. Then commit, push and open a PR. Do not merge.
