'use client';
import { useEffect, useRef, useState } from 'react';
import { nextShown } from '@/lib/stage-award-layer';

type Props = {
  /** Public URL of the image the stage row asks for; null when the stage is not in the award phase. */
  src: string | null;
  /** `reduce_effects` or `safe_mode`: cut instead of crossfading. */
  reduce: boolean;
  /** Local copy of a URL when the laptop has one (`useStageAwards().source`). */
  source: (url: string) => string;
  /** The stage revision: a failed load is also tried again when it changes. */
  rev?: number;
};

/**
 * The Nourish Awards image, full window above the board and any loop: edge to edge on the LED wall, letterboxed on
 * 16:9, never cropped. It only ever paints the image the stage row names (before REVEAL that is always a title image)
 * and keeps the image already on screen until the next one has fully loaded and decoded; if the next one fails, the
 * current one stays. When the stage leaves the award phase the layer disappears at once.
 */
export function StageAward({ src, reduce, source, rev = 0 }: Props) {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, string>>(() => new Map()); // URL -> the source that loaded
  const [shown, setShown] = useState<string | null>(null);
  const [retry, setRetry] = useState(0); // bumped by the 2 s timer after a failed load
  const [prev, setPrev] = useState<string | null>(null); // the image fading out under the new one
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;

  // Decided during render (React's "state from the previous render" pattern), so leaving the award phase
  // or switching image never paints a frame of the old decision.
  const want = nextShown(shown, src, new Set(loaded.keys()));
  if (want !== shown) {
    setPrev(want && shown ? shown : null);
    setShown(want);
  }

  useEffect(() => {
    if (!src || loadedRef.current.has(src)) return;
    let cancelled = false;
    const resolved = source(src);
    const img = new Image();
    img.src = resolved;
    let timer: ReturnType<typeof setTimeout> | undefined;
    img.decode().then(
      () => { if (!cancelled) setLoaded((m) => new Map(m).set(src, resolved)); },
      // keep what is on screen and try again shortly (a new revision also retries at once)
      () => { if (!cancelled) timer = setTimeout(() => setRetry((n) => n + 1), 2000); },
    );
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [src, rev, source, retry]);

  if (src === null) return null;
  const top = want ? loaded.get(want) : undefined;
  const under = prev && !reduce ? loaded.get(prev) : undefined;
  const fade = reduce ? '' : ' stage__award-img--in';
  // Keys are the URLs, so the image on screen keeps its element when it moves underneath (no reload, no flash).
  /* eslint-disable @next/next/no-img-element -- full-window stage image from Supabase Storage or a local blob URL */
  return (
    <div className="stage__award" aria-hidden="true">
      {under && prev && <img key={prev} className="stage__award-img stage__award-img--out" src={under} alt="" />}
      {top && want && (
        <img key={want} className={`stage__award-img${fade}`} src={top} alt="" onAnimationEnd={() => setPrev(null)} />
      )}
    </div>
  );
  /* eslint-enable @next/next/no-img-element */
}
