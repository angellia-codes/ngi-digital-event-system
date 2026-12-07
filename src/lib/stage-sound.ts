import { CUE_FILES, type CueName } from './stage-cues';
import { SOUND_CUES, soundCue, soundFile, type SoundCueKey } from './sound-board';

/** Loudness of each cue relative to the others (the files are already level-matched; the vendor sets the PA fader). */
const CUE_GAIN: Record<CueName, number> = { roll: 0.9, title: 0.8, reveal: 1, 'reveal-big': 1, void: 0.9, spin: 0.9, land: 1 };
const SPIN_FADE_IN_S = 0.4;
const STOP_FADE_S = 0.15;
const BOARD_STOP_FADE_S = 1.0; // Stop / Stop all from the admin sound board
const BED_CROSSFADE_S = 1.5; // starting one background bed fades the other out
const RESTART_FADE_S = 0.08; // the same cue tapped again restarts it
const LATE_LOAD_MS = 3_000; // a cue whose file arrives later than this after the tap is dropped

/**
 * Stage sound cues played from MP3 files with Web Audio. Browsers only allow audio after a tap or key press, so
 * nothing plays until `enable()` has run (the "Aktifkan suara" button or the S key). `enable()` also downloads and
 * decodes every cue, so a cue never waits for the network during the show. If a file is missing or cannot be
 * decoded, that cue falls back to a short synthesized tone instead of staying silent.
 */
export function createSound() {
  let ctx: AudioContext | null = null;
  const buffers = new Map<CueName, AudioBuffer>();
  let roll: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  function tone(freq: number, at: number, len: number, type: OscillatorType, volume: number) {
    if (!ctx) return;
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + len + 0.05);
  }

  function fallback(cue: CueName) {
    if (cue === 'roll' || cue === 'spin') return; // a beep is worse than silence under a rolling number
    if (cue === 'reveal' || cue === 'reveal-big') {
      tone(523, 0, 0.12, 'square', 0.06);
      tone(659, 0.12, 0.12, 'square', 0.06);
      tone(784, 0.24, 0.3, 'square', 0.06);
    } else if (cue === 'void') {
      tone(220, 0, 0.25, 'triangle', 0.08);
      tone(165, 0.25, 0.35, 'triangle', 0.08);
    } else {
      tone(196, 0, 0.2, 'sawtooth', 0.07);
      tone(392, 0.2, 0.35, 'sawtooth', 0.07);
    }
  }

  async function load(cue: CueName, url: string) {
    if (!ctx || buffers.has(cue)) return;
    try {
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) return;
      buffers.set(cue, await ctx.decodeAudioData(await res.arrayBuffer()));
    } catch {
      /* keep the fallback tone for this cue */
    }
  }

  function stopRoll() {
    if (!ctx || !roll) return;
    const { src, gain } = roll;
    roll = null;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + STOP_FADE_S);
    try { src.stop(t + STOP_FADE_S + 0.02); } catch { /* already stopped */ }
  }

  // Sound board (admin console): one playing instance per cue; background beds loop until stopped.
  const boardBuffers = new Map<SoundCueKey, AudioBuffer>();
  const boardLoads = new Map<SoundCueKey, Promise<void>>();
  const boardPlaying = new Map<SoundCueKey, { src: AudioBufferSourceNode; gain: GainNode }>();

  function loadBoard(key: SoundCueKey): Promise<void> {
    const pending = boardLoads.get(key);
    if (pending) return pending;
    const p = (async () => {
      if (!ctx) return;
      try {
        const res = await fetch(soundFile(key), { cache: 'force-cache' });
        if (res.ok) boardBuffers.set(key, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        /* that button stays silent; the next tap tries again */
      }
      if (!boardBuffers.has(key)) boardLoads.delete(key);
    })();
    boardLoads.set(key, p);
    return p;
  }

  function fadeOut(key: SoundCueKey, seconds: number) {
    const node = boardPlaying.get(key);
    if (!ctx || !node) return;
    boardPlaying.delete(key);
    const t = ctx.currentTime;
    node.gain.gain.cancelScheduledValues(t);
    node.gain.gain.setValueAtTime(node.gain.gain.value, t);
    node.gain.gain.linearRampToValueAtTime(0, t + seconds);
    try { node.src.stop(t + seconds + 0.02); } catch { /* already stopped */ }
  }

  function startBoard(key: SoundCueKey) {
    const buf = boardBuffers.get(key);
    const cue = soundCue(key);
    if (!ctx || !buf || !cue) return;
    fadeOut(key, RESTART_FADE_S);
    if (cue.loop) for (const other of SOUND_CUES) if (other.loop && other.key !== key) fadeOut(other.key, BED_CROSSFADE_S);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    src.loop = cue.loop;
    if (cue.loop) {
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + BED_CROSSFADE_S);
    }
    src.connect(gain).connect(ctx.destination);
    src.start();
    const node = { src, gain };
    boardPlaying.set(key, node);
    src.onended = () => { if (boardPlaying.get(key) === node) boardPlaying.delete(key); };
  }

  return {
    /** Downloads and decodes every sound-board file in the background (about 7 MB). */
    preloadBoard: () => Promise.all(SOUND_CUES.map((c) => loadBoard(c.key))).then(() => boardBuffers.size),
    boardReady: () => boardBuffers.size,
    boardTotal: SOUND_CUES.length,
    async playBoard(key: SoundCueKey) {
      if (!ctx) return;
      if (!boardBuffers.has(key)) {
        const asked = Date.now();
        await loadBoard(key);
        if (Date.now() - asked > LATE_LOAD_MS) return;
      }
      startBoard(key);
    },
    stopBoard: (key: SoundCueKey) => fadeOut(key, BOARD_STOP_FADE_S),
    stopAllBoard() {
      for (const key of [...boardPlaying.keys()]) fadeOut(key, BOARD_STOP_FADE_S);
      stopRoll();
    },
    isOn: () => ctx !== null,
    /** How many cue files are ready, for the button label. */
    ready: () => buffers.size,
    total: Object.keys(CUE_FILES).length,
    async enable(): Promise<boolean> {
      try {
        ctx ??= new AudioContext();
        await ctx.resume();
        tone(880, 0, 0.12, 'square', 0.05);
      } catch {
        ctx = null;
        return false;
      }
      await Promise.all((Object.entries(CUE_FILES) as [CueName, string][]).map(([cue, url]) => load(cue, url)));
      return true;
    },
    play(cue: CueName) {
      if (!ctx) return;
      const buf = buffers.get(cue);
      if (!buf) { fallback(cue); return; }
      const looped = cue === 'roll' || cue === 'spin';
      if (looped) stopRoll(); // a redraw restarts the roll from the top
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      if (cue === 'spin') {
        src.loop = true; // until STOP (or anything else) ends the spin
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(CUE_GAIN.spin, ctx.currentTime + SPIN_FADE_IN_S);
      } else {
        gain.gain.value = CUE_GAIN[cue];
      }
      src.connect(gain).connect(ctx.destination);
      src.start();
      if (looped) {
        roll = { src, gain };
        src.onended = () => { if (roll?.src === src) roll = null; };
      }
    },
    stopRoll,
  };
}
