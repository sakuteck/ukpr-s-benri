export interface PianoCacheStats {
  count: number;
  totalBytes: number;
  persisted: boolean;
}

export const PIANO_CACHE_NAME = 'ukpr-steinway-grand-v1';
const SW_PIANO_CACHE_NAME = 'steinway-piano-samples-v1';

let persistRequested = false;

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    if (!persistRequested) {
      persistRequested = true;
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function getPianoCacheStats(): Promise<PianoCacheStats> {
  if (typeof caches === 'undefined') {
    return { count: 0, totalBytes: 0, persisted: false };
  }
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const name of [PIANO_CACHE_NAME, SW_PIANO_CACHE_NAME]) {
    try {
      const exists = await caches.has(name);
      if (!exists) continue;
      const cache = await caches.open(name);
      const keys = await cache.keys();
      for (const req of keys) {
        if (seen.has(req.url)) continue;
        seen.add(req.url);
        try {
          const res = await cache.match(req);
          if (res) {
            const cl = res.headers.get('content-length');
            if (cl) {
              totalBytes += parseInt(cl, 10) || 0;
            } else {
              const buf = await res.clone().arrayBuffer();
              totalBytes += buf.byteLength;
            }
          }
        } catch {
          // ignore individual entry sizing errors
        }
      }
    } catch {
      // ignore inaccessible cache
    }
  }

  let persisted = false;
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    persisted = false;
  }

  return { count: seen.size, totalBytes, persisted };
}

export async function clearPianoCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await Promise.all([
    caches.delete(PIANO_CACHE_NAME).catch(() => false),
    caches.delete(SW_PIANO_CACHE_NAME).catch(() => false),
  ]);
}

export class RobustPianoCacheStorage {
  private cachePromise: Promise<Cache | null> | null = null;
  private swCachePromise: Promise<Cache | null> | null = null;

  constructor(private cacheName: string) {
    if (typeof caches !== 'undefined') {
      this.cachePromise = caches.open(cacheName).catch(() => null);
      this.swCachePromise = caches.open(SW_PIANO_CACHE_NAME).catch(() => null);
      requestPersistentStorage().catch(() => {});
    }
  }

  public async fetch(url: string): Promise<Response> {
    const request = new Request(url, { mode: 'cors' });

    if (this.cachePromise) {
      const cache = await this.cachePromise;
      if (cache) {
        const hit = await cache.match(request, { ignoreSearch: true }).catch(() => undefined);
        if (hit && hit.ok && hit.status === 200) {
          return hit;
        }
      }
    }

    if (this.swCachePromise) {
      const swCache = await this.swCachePromise;
      if (swCache) {
        const hit = await swCache.match(request, { ignoreSearch: true }).catch(() => undefined);
        if (hit && hit.ok && hit.status === 200) {
          if (this.cachePromise) {
            const cache = await this.cachePromise;
            cache?.put(request, hit.clone()).catch(() => {});
          }
          return hit;
        }
      }
    }

    if (typeof caches !== 'undefined') {
      const globalHit = await caches.match(url, { ignoreSearch: true }).catch(() => undefined);
      if (globalHit && globalHit.ok && globalHit.status === 200) {
        return globalHit;
      }
    }

    const backoffs = [0, 350, 900];
    let lastError: unknown = null;

    for (let attempt = 0; attempt < backoffs.length; attempt++) {
      if (backoffs[attempt] > 0) {
        await new Promise((r) => setTimeout(r, backoffs[attempt]));
      }
      try {
        const res = await fetch(request);
        if (res.ok && res.status === 200) {
          if (this.cachePromise) {
            const cache = await this.cachePromise;
            if (cache) {
              cache.put(request, res.clone()).catch(() => {});
            }
          }
          return res;
        }
        lastError = new Error(`HTTP ${res.status} loading ${url}`);
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to fetch sample: ${url}`);
  }
}
