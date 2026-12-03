# NourishFest 2026 — Stage display sound cues

**Date:** 2026-12-03 · **Decided by:** Angel

## Decisions
- The stage laptop's audio is patched into the venue PA.
- The sound vendor plays every manual cue from the "NourishFest 2026 Sound Cues" pack (walk-up/walk-off stingers, GOT intro/outro, background beds, tape stop, opening/closing effects).
- The stage display plays its own cues automatically on the door-prize draw and the Nourish Awards (option A). There is no MC sound board.
- The cues also play in the projector-safe look (it used to mute them): that switch is about the picture.

## Cue map
See `docs/runbooks/stage-setup.md`, "Sound cues the stage plays by itself". Logic: `src/lib/stage-cues.ts` (pure, tested in `tests/unit/stage-cues.test.ts`); playback: `src/lib/stage-sound.ts` (Web Audio, all files decoded when sound is enabled, synth-tone fallback per cue).

## Files (`public/sounds/stage/`, MP3 192 kbps, about 0.8 MB in total)
| File | Built from (cue pack) |
| :---- | :---- |
| draw-roll.mp3 | First 5.0 s of the long snare roll with a crescendo, plus the crash from the short roll placed at exactly 5.00 s (`ROLL_MS`) |
| title.mp3 | Channel-flip static |
| reveal.mp3 | Winner reveal stinger + crowd cheer at 0.5 s |
| reveal-big.mp3 | Confetti cannon + stinger + cheer (Best Employee of the Year only) |
| void.mp3 | CRT power-off |

Sound effects: Epidemic Sound via Higgsfield. Stinger music: generated on Higgsfield. If `ROLL_MS` changes, rebuild draw-roll.mp3 so the crash still lands on the stop.
