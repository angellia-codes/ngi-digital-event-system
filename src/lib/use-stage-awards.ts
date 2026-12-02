'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './client';
import { IMAGE_KEYS } from './stage-awards';

/**
 * Object names carry a random suffix and change whenever an image is replaced, so a replaced image is a new URL and
 * this cache never needs a version bump.
 */
const CACHE = 'nf-stage-awards-v1';
const REFRESH_MS = 60_000;

type AwardImage = { key: string; url: string };

async function openCache(): Promise<Cache | null> {
  try { return typeof caches === 'undefined' ? null : await caches.open(CACHE); } catch { return null; }
}

const isImage = (res: Response) => res.ok && (res.headers.get('content-type') ?? '').startsWith('image/');

/** The image as a blob, from the laptop's cache when it is there, otherwise downloaded and stored. Null on failure. */
async function cachedBlob(cache: Cache | null, url: string): Promise<Blob | null> {
  if (!cache) { // no Cache Storage (e.g. not a secure context): still warm the browser's own cache
    const res = await fetch(url, { mode: 'cors' });
    return isImage(res) ? res.blob() : null;
  }
  const hit = await cache.match(url);
  if (hit) return hit.blob();
  const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
  if (!isImage(res)) return null;
  await cache.put(url, res.clone());
  return res.blob();
}

/**
 * Keeps every award image on the stage laptop before the show, like `useStageVideos`, so a title or winner appears
 * from the laptop itself. The list comes from `/api/stage/awards` (stage session only) on mount and every minute;
 * anything that failed is tried again then. `source(url)` returns a local object URL once the image is stored,
 * otherwise the network URL. Preloading never shows anything: only the stage row decides what is on screen.
 */
export function useStageAwards() {
  const [list, setList] = useState<AwardImage[]>([]);
  const [stored, setStored] = useState<ReadonlySet<string>>(() => new Set());
  const local = useRef(new Map<string, string>()); // network URL -> object URL
  const busy = useRef(false);

  const fill = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await api<{ images: AwardImage[] }>('/api/stage/awards');
      if (!r.ok || !Array.isArray(r.data?.images)) return; // keep what we have; the next round tries again
      const images = r.data.images;
      setList(images);
      const cache = await openCache();
      const urls = new Set(images.map((i) => new Request(i.url).url)); // the cache stores normalised URLs
      if (cache) { // forget images that were replaced or removed (their objects are already gone)
        for (const req of await cache.keys()) if (!urls.has(req.url)) await cache.delete(req);
      }
      for (const { url } of images) { // one at a time, in the order the list comes back (alphabetical by key, not show order)
        if (local.current.has(url)) continue;
        let blob: Blob | null = null;
        try { blob = await cachedBlob(cache, url); } catch { blob = null; }
        if (!blob) continue;
        local.current.set(url, URL.createObjectURL(blob));
        setStored((s) => new Set(s).add(url));
      }
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    fill();
    const id = setInterval(fill, REFRESH_MS);
    return () => clearInterval(id);
  }, [fill]);

  // Object URLs are only released when the page closes: one may still be painted on the wall after its image was replaced.
  useEffect(() => {
    const made = local.current;
    return () => { for (const u of made.values()) URL.revokeObjectURL(u); made.clear(); };
  }, []);

  /** Forget the stored copies and download them all again. */
  const refresh = useCallback(async () => {
    try { if (typeof caches !== 'undefined') await caches.delete(CACHE); } catch { /* ignore */ }
    local.current.clear(); // not revoked: the wall may be showing one of them right now
    setStored(new Set());
    await fill();
  }, [fill]);

  const source = useCallback((url: string): string => local.current.get(url) ?? url, []);

  const ready = list.filter((i) => stored.has(i.url)).length;
  return { ready, total: IMAGE_KEYS.length, source, refresh };
}
