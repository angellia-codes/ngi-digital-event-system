# Stage video: Neon Dancer loop (short design)

**Date:** 6 Dec 2026 · **For:** NourishFest 2026, Tue 8 Dec, Baruna Ballroom LED wall (1520×640) · **Status:** awaiting Angel's approval

## Intent
Angel wants the 3D neon metallic dancer clip on the LED wall during the **dance / party segment**. It is the ninth loop in Admin → Stage videos and behaves like the other eight: preloaded on the stage laptop, played full-window, muted and looping, and replaced automatically by SHOW PRIZE/DRAW.

## Source
`3D_Neon_Metallic_Man_Dancing_On_Stage_preview_1959659.mp4`: 1920×1080, 30 fps, 6.9 s, H.264, 20.8 MB, no audio. A dancer made of mirrored tiles in a pink/blue neon tunnel; the camera keeps moving, so the last frame does not match the first.

## Decisions
| Topic | Decision | By |
|---|---|---|
| Use | Dance / party segment | Angel |
| Size | 1520×640, the wall's native size | Angel |
| Framing | **B: fill.** Scale to 1520 wide (1520×855), then crop 640 tall starting 150 px from the top, so the dancer runs from head to feet. Most of the floor reflection is lost, and his head grazes the top edge for a moment in a couple of moves. | Angel |
| Loop seam | **Short crossfade:** the last 0.5 s blends into the first 0.5 s, giving a seamless ≈6.4 s loop with a brief faint double image at the join. The alternatives were a hard cut every 6.9 s, or forward-then-backward (no jump, but he dances in reverse half the time). | Claude's call; Angel can switch |

## Output
`nf26-neon-dancer.mp4`: 1520×640, 30 fps, H.264 yuv420p, no audio track, faststart, ≈6.4 s; well under the 50 MB bucket limit. Checks:
- the join is invisible (the frame difference across the seam matches an ordinary frame-to-frame change);
- the head and feet stay in frame across the clip;
- the file is shown to Angel before it goes in the app.

## App change (same pattern as the BOD loops, PR #8)
- `src/lib/stage-videos.ts`: add `{ key: 'neon_dancer', label: 'Neon Dancer', file: 'nf26-neon-dancer.mp4' }` as the ninth entry. The counter then reads "Videos n/9 ready" (it uses the list length).
- Migration `20261206000025_stage_video_dancer.sql`: `create or replace` `set_stage_video` with `neon_dancer` added to the accepted keys; nothing else changes.
- Tests: the unit test key list; the DB test plan for the new key.
- Runbook `docs/runbooks/stage-setup.md`: add the file to the table and change the count to 9. Also fix the stale line telling people to replace a file "under the same name"; since 2 Dec, the rule is to upload under a new name (`-v2`) and point the app at it.

## Constraints
- Apply the migration only on Angel's "apply migration"; merge only on "merge".
- Upload `nf26-neon-dancer.mp4` to the `stage-videos` bucket **before** the merge goes live, or the counter shows 8/9.
- Event is Tue 8 Dec: needs to land by Mon 7 Dec for the laptop test.

## Non-goals
No audio (the stage loops are silent; the DJ plays music). No re-edit of the dance itself, no text or branding overlay.

## Risk to flag
The file name ("preview_…") looks like a stock-site preview copy. No watermark is visible, but previews are often not licensed for public use. Angel to confirm that the licensed file was bought, or swap in the licensed download (same process).
