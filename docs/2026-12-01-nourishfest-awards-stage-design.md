# NourishFest 2026 — Nourish Awards on the Stage Display (Design)

**Date:** 2026-12-01
**Status:** Approved by Angel, 1 Dec 2026
**Owner:** HR (Angel)
**Depends on:** NourishFest digital event system (Next.js + Supabase): stage display `/stage`, MC screen `/station/mc` (spec 2026-11-09), stage videos (migrations 20 and 21)
**Deadline:** built and passed in rehearsal before the 6 December code freeze. Event is 8 December.
**Source of the visuals:** Canva deck "Nourish Awards 2026" (DAHbO_bEcmA), 10 pages at the LED ratio (2.375:1)

---

## 1. Intent

Run the Nourish Awards segment from the event system instead of from a Canva deck on a separate show laptop. The LED wall already shows `/stage`, and the MC already has the event system on their phone. The awards should run from the same place, with no second laptop, no HDMI switch and no live dependency on Canva.

Each award is built up by the MC. The stage shows the award title first and the winner only when the MC taps REVEAL, the same way the door prize keeps the winner hidden until the MC confirms.

### Goals
- The stage shows each award exactly as designed in the Canva deck (same look, same order).
- Per award, two states: **title** (award name only) and **winner** (award name, photo(s), name(s), outlet/department).
- The MC drives it from an **Awards** tab on the MC phone: show title → REVEAL → next award.
- Awards with several winners (MVP of Department, Social Butterfly) reveal all their winners on one tap.
- A late name or photo fix is an image upload in admin, with no code change and no redeploy.

### Non-goals
- **The opener video.** It is played separately by the LED vendor from a flashdisk (too large for Supabase). The app takes over after it.
- Nominee screens, voting, scoring (the Nourish Awards voting app is a separate system and is not connected).
- Per-name animation, sound cues or music from the stage for the awards.
- Editing names or photos inside the app. Names and photos live in Canva; the app shows exported images.

### Anti-goals (a failure even if it technically works)
- A winner's name or photo visible on the LED before the MC taps REVEAL, including during a slow load or on a stage reload.
- The awards fighting the door prize draw or a background video for the screen.
- A blank or broken screen if the venue connection is slow when a page changes.

---

## 2. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | **Canva pages exported as images.** Two images per award (title, winner) plus standby and closing. The stage shows them full screen; admin can replace any image. | Looks exactly like the approved deck; smallest build; reuses the stage-video pattern. Names and photos stay in Canva, so fixes are re-export + upload. |
| 2 | App draws the pages from admin data (award list, winners, photo uploads). | HR edits everything in the app and the reveal can animate, but it is the most work (tables, admin page, uploads, layout), looks close to the deck but not identical, and is the riskiest before the 6 Dec freeze. |
| 3 | App draws the pages from winners written into code. | Less work than 2, but any fix needs a developer and a redeploy, and it still doesn't match the deck exactly. |

Angel picked approach 1 (1 Dec). Reveal style: **title first, then REVEAL** (Angel, 1 Dec).

---

## 3. The show sequence

Fixed order, matching the deck. Each award has a title step and a winner step.

| # | Key | Title step | Winner step |
|---|---|---|---|
| 0 | `standby` | NOURISH AWARDS 2026 title (deck page 10), image `awards_title` | — |
| 1 | `mvp` | MVP OF DEPARTMENT | 7 winners |
| 2 | `social_butterfly` | SOCIAL BUTTERFLY AWARD | 3 winners (one per outlet) |
| 3 | `nourish_heart` | NOURISH HEART AWARD | 1 winner |
| 4 | `unsung_hero` | UNSUNG HERO AWARD | 1 winner |
| 5 | `breakthrough` | BREAKTHROUGH AWARD | 1 winner |
| 6 | `google_review` | MOST MENTIONED ON GOOGLE REVIEW OF THE YEAR | 1 winner |
| 7 | `beoty` | BEST EMPLOYEE OF THE YEAR | 2 winners (BOH, FOH) — the finale |
| 8 | `closing` | Same `awards_title` image | — |

The opener ends on the NOURISH AWARDS 2026 title, so the stage waits on the same title and the switch back from the flashdisk is seamless (Claude's call). Deck pages 1 and 2 (the dark stage, and the old opener page) are not used.

The list of keys, their order and their labels is fixed in code (`src/lib/stage-awards.ts`), like `src/lib/stage-videos.ts`. Changing the order or adding an award is a code change. Angel's 7 MVP winners are treated as final (Claude's call; she can say otherwise).

### Segment flow on the night
1. DJ fades out; MC introduces the awards.
2. LED vendor switches the wall to the flashdisk and plays the opener.
3. Before the opener ends, the MC (or admin) puts the stage on `standby`.
4. Opener ends on its title; LED vendor switches the wall back to the stage laptop, which shows the same title.
5. For each award: MC taps **SHOW** (title on screen) → builds it up → "and the winner is…" → taps **REVEAL** (winner page on screen) → winners come up → MC taps **NEXT** (next award's title).
6. After the finale: NEXT shows `closing`. When the MC hands back to the DJ, MC or admin taps **CLEAR STAGE** (back to idle, or the admin puts a background loop on).

---

## 4. Images (Canva export)

### What gets exported
- 15 PNGs at **1520 × 640** (LED native): `awards_title` (deck page 10), and a `title` and `winner` image for each of the 7 awards.
- **Winner images** are the deck pages as they are.
- **Title images** are copies of each winner page with the photo(s), names, outlets and the "WINNER(S)" label hidden: same background, same title text, same position. They are added to Angel's deck after a "STAGE TITLES (do not present)" divider page, so the deck stays the single source. Her existing pages are not changed. (Claude makes these.)
- File names: `{key}-title.png`, `{key}-winner.png`, `awards-title.png`.
- **Part of this build, done by Claude:** adding the title-only pages to the deck, exporting all 15 images, and the first upload (through the admin page, or a one-off script with the service key, whichever is quicker). Nothing can be rehearsed until this is done, so it is the first task.

### Where they live
- New public Supabase Storage bucket `stage-awards` (PNG/JPEG only, 5 MB per file), like `stage-videos`.
- Risk accepted: anyone who guessed the URL could see a winner image before the show. To make that impractical, each stored object name carries a random suffix generated at upload (e.g. `beoty-winner-7f3k9q.png`), and only the database knows the current name (Section 5.1). The bucket allows no listing.

### Replacing an image
- Admin page **Awards** (`/admin/awards`): one row per step with a thumbnail of each image, its upload time, and a **Replace** button.
- Upload goes through a server route that uses the service role, checks type, size and shape (aspect ratio 2.375:1 within 1%, at least 1278 px wide; reject anything else with a clear message; the stage scales it), stores it under a new random name, records the new name, and deletes the old object. Canva exports can be a pixel off, so an exact-size check would reject a late fix (Claude's call).
- An image can be replaced any time, including during the show. If the step is currently on screen, the stage swaps to the new image on its next update.

---

## 5. Data and stage state

### 5.1 New table `stage_award_images`

| Column | Notes |
|---|---|
| `event_id` | |
| `image_key` | e.g. `beoty-winner`, `awards-title` — must be one of the 15 fixed keys (checked in the write function) |
| `object_name` | current object in `stage-awards` |
| `updated_at`, `updated_by` | |

Primary key `(event_id, image_key)`. No public read: the stage gets the URLs through its existing state route.

### 5.2 New table `stage_award_notes`

| Column | Notes |
|---|---|
| `event_id`, `award_key` | PK; one of the 7 award keys |
| `mc_note` | free text: winner names as the MC should say them, pronunciation, script line |
| `revealed_at` | set the first time the award is revealed (for the MC tab's ✅). No new report: the audit log covers it (Claude's call) |

### 5.3 Stage phase `award`
- `stage_state.phase` gains `award` (widen the check constraint and `PHASES` in `src/lib/stage.ts`).
- Payload: `{ "award": "<step key>", "revealed": false | true }`. `standby` and `closing` are always `revealed: false` and have one image.
- The payload never carries winner names; the stage only learns which image to show.

### 5.4 Function `set_stage_award(p_event, p_key, p_reveal, p_from, p_actor)`
- `p_key` null = clear: only acts when the phase is `award` (returns `NOT_SHOWING` otherwise), writes `idle`.
- Takes the same advisory lock as the draw and video functions. Returns `DRAW_IN_PROGRESS` if a draw is in status `drawn`. Replaces a playing background video (the award takes the screen, like a prize does).
- `p_from` = the step the device believes is on screen (`{award, revealed}` or null). If the stage is not in that state → return `ALREADY_MOVED` with the current state and change nothing. This stops two MC phones, or a retried tap, from skipping an award.
- `p_reveal = true` is only accepted for one of the 7 awards and only when that award's title is on screen. Sets `revealed_at` if empty.
- Audits every change (`stage_award`, `stage_award_reveal`, `stage_award_clear`).
- Unknown key → `INVALID_AWARD`.

### 5.5 Draw and video interplay
- Starting a draw or showing a prize intro while an award is on screen: allowed; the prize takes the screen (same as it does over a video). The MC tab then shows that the stage is no longer on awards.
- Starting a background video while an award is on screen: allowed from admin (it replaces the award); not offered on the MC tab.

---

## 6. Stage display (`/stage`)

- In phase `award`, a full-screen image layer sits above the 1280 × 720 artboard, like the video layer: black background, image scaled to **contain** (letterboxed if the screen is not 2.375:1; on the LED it fills exactly). No header, footer or "LIVE" mark.
- **Title → winner:** crossfade about 600 ms. With `reduce_effects` on, or safe mode: instant cut.
- **Preloading:** when the stage page opens, it downloads all 15 images into the browser cache (same approach as `useStageVideos`, its own cache name). The controls show "Awards 15/15" next to the videos counter. A replaced image (new object name) is downloaded when the stage sees the new name in its state.
- **Never reveal early:** a winner image is shown only when the payload says `revealed: true`. If the winner image is not cached and not loaded yet, the stage keeps showing the title image until it is (no blank frame, no partial image). If the title image itself is missing, show the `awards_title` image.
- No sound cues for the awards.

---

## 7. MC screen — new **Awards** tab

Bottom tabs become: Rundown · VIP · Pax · Draw · Awards.

- **Status line:** what the stage shows now: "Standby", "MVP OF DEPARTMENT — title", "… — WINNERS SHOWN", "Closing", or "Stage is not on awards" (idle, prize, video).
- **Step list** in show order. Each award row: label, ✅ if revealed before, and its `mc_note` (expanded for the current award, collapsed for the rest; tap to preview).
- **One big button** that always does the next thing:
  - stage not on awards → **MULAI AWARDS** (shows `standby`)
  - on `standby` → **SHOW: MVP OF DEPARTMENT**
  - title on screen → **REVEAL** (gold, the largest)
  - winners on screen → **NEXT: <next award>**; after the last award → **CLOSING**
  - on `closing` → disabled; text "Selesai"
- **Smaller controls:** **CLEAR STAGE** (asks to confirm) and tap any award row → "Tampilkan judul award ini?" (shows that award's title; for a mistake or a re-show; never jumps straight to a winner).
- Same polling as the rest of the MC screen (state every 2 s). On `ALREADY_MOVED` the tab refreshes and shows a short notice.
- **Rundown link:** new rundown segment kind `awards`. When it becomes current, MC devices switch to the Awards tab once (same as `door_prize` → Draw).
- UI strings follow the EN/ID toggle (ID default).

Admin can drive the same controls from the **Awards** admin page (backup operator on a laptop).

---

## 8. Admin

- **`/admin/awards`:** images (Section 4), MC note per award, a live preview of what the stage shows, and the same SHOW / REVEAL / NEXT / CLEAR controls.
- **Rundown editor:** segment kind gains `awards`.
- **Cue card print page:** each award's MC note under the awards segment.
- **Go-live / rehearsal reset:** clears `revealed_at` and puts the stage back to idle; keeps images and notes.

---

## 9. Routes

| Route | Who | Purpose |
|---|---|---|
| `GET /api/stage/state` (extended) | stage | Adds the current object name for each award image key |
| `POST /api/station/mc/award` | `mc`, admin | `{ key \| null, reveal, from }` → `set_stage_award` |
| `GET /api/station/mc/awards` | `mc`, admin | Steps, notes, `revealed_at`, current stage phase/payload |
| `GET/POST /api/admin/awards` | admin | List images + notes; update a note |
| `POST /api/admin/awards/image` | admin | Multipart upload for one image key (Section 4) |

---

## 10. Failure handling

| Case | Behaviour |
|---|---|
| Two MC phones tap at once | First wins; the other gets `ALREADY_MOVED` and refreshes |
| Tap retried after a network error | Same `from` → safe; never skips an award |
| Venue connection drops mid-segment | Images are already on the stage laptop; the stage holds the current image. MC taps fail with the existing offline banner. Fallback: the Canva deck / PowerPoint backup on a laptop (existing run sheet) |
| Stage page reloaded mid-award | Comes back on the current step; if it was a title, the winner stays hidden |
| Wrong award shown | MC taps the right award row (title only) |
| Image wrong on the night | Admin replaces it; stage swaps on its next update |
| A draw is live | Award buttons return `DRAW_IN_PROGRESS`; MC finishes the draw first |

---

## 11. Testing and rehearsal

- **SQL:** `set_stage_award` concurrency (`ALREADY_MOVED`), reveal only from the matching title, `DRAW_IN_PROGRESS`, clear only from `award`, `revealed_at` set once, unknown keys rejected.
- **API:** role guards (`mc` and admin only; upload admin only); upload rejects wrong type, size and dimensions.
- **Stage:** the winner image never appears before `revealed: true` (including on reload and with the cache cleared); letterboxing on a 16:9 laptop; reduce-effects cut.
- **Rehearsal (on the LED, before 6 Dec):** full sequence from standby to closing on two MC phones; flashdisk opener hand-over with the LED vendor; replace one image mid-run; airplane mode on one phone; reload the stage on a title step; check the smallest text (outlet names on the MVP page) from the back of the room.
- Update `docs/runbooks/event-day.md` and the awards run sheet: opener from flashdisk, stage laptop on `standby` before the switch back.

---

## 12. Left to the builder
- Exact crossfade timing and easing.
- Component and file structure, following existing patterns (`stage-videos`, `DrawTab`).
- Migration numbering.
- Wording of notices, within the existing EN/ID string tables.
