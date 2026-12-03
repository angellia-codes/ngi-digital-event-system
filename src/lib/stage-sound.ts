import { CUE_FILES, type CueName } from './stage-cues';

/** Loudness of each cue relative to the others (the files are already level-matched; the vendor sets the PA fader). */
const CUE_GAIN: Record<CueName, number> = { roll: 0.9, title: 0.8, reveal: 1, 'reveal-big': 1, void: 0.9 };
const STOP_FADE_S = 0.15;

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
    if (cue === 'roll') return; // a beep is worse than silence under a rolling number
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

  return {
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
      if (cue === 'roll') stopRoll(); // a redraw restarts the roll from the top
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      gain.gain.value = CUE_GAIN[cue];
      src.connect(gain).connect(ctx.destination);
      src.start();
      if (cue === 'roll') {
        roll = { src, gain };
        src.onended = () => { if (roll?.src === src) roll = null; };
      }
    },
    stopRoll,
  };
}
