"use client";

/**
 * Warm the slow artifact endpoints before a reader clicks.
 *
 * `/api/image/brief` and the export routes render on the server and are cached at the
 * edge for an hour. A hover, focus or pointerdown starts the render and keeps the blob
 * promise, so the click reuses the same request instead of paying the cold render.
 * Only same-origin `/api/` routes are warmed: page documents are deliberately not
 * prefetched (`tests/repoRules/documentPrefetch.test.ts`, Cloudflare refuses `Sec-Purpose: prefetch`).
 */
const MAX_WARMED_BLOBS = 8;
const warmedBlobs = new Map<string, Promise<Blob>>();
const warmedAssets = new Set<string>();

export const loadWarmBlob = (url: string): Promise<Blob> => {
  const existing = warmedBlobs.get(url);
  if (existing) return existing;

  const pending = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Asset answered HTTP ${response.status}`);
      return new Blob([await response.arrayBuffer()], {
        type: response.headers.get("content-type") ?? "application/octet-stream",
      });
    })
    .catch((error: unknown) => {
      warmedBlobs.delete(url);
      throw error;
    });

  warmedBlobs.set(url, pending);
  if (warmedBlobs.size > MAX_WARMED_BLOBS) {
    const oldest = warmedBlobs.keys().next().value;
    if (oldest) warmedBlobs.delete(oldest);
  }
  return pending;
};

/** Warm an artifact route whose bytes we do not need to keep (downloads). */
export const warmAsset = (url: string | null | undefined): void => {
  if (!url || !url.startsWith("/api/") || warmedAssets.has(url) || warmedBlobs.has(url)) return;
  warmedAssets.add(url);
  void fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Asset answered HTTP ${response.status}`);
      await response.arrayBuffer();
    })
    .catch(() => {
      warmedAssets.delete(url);
    });
};
