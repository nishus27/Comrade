import { OCR_ASSETS, OCR_CACHE_NAME, OCR_CACHE_PREFIX } from './ocrAssets.js';

/**
 * Explicit Cache Storage for the three English OCR files.
 * The service worker fills `comrade-ocr-v1` on the first same-origin fetch.
 * This module does not download a second copy and does not treat HTTP cache as offline proof.
 */
export async function purgeStaleOcrCaches(cacheStorage = globalThis.caches) {
  if (!cacheStorage?.keys || !cacheStorage?.delete) return [];
  const names = await cacheStorage.keys();
  const stale = names.filter((name) => name.startsWith(OCR_CACHE_PREFIX) && name !== OCR_CACHE_NAME);
  await Promise.all(stale.map((name) => cacheStorage.delete(name)));
  return stale;
}

export async function verifyOcrAssetsCached(cacheStorage = globalThis.caches) {
  const required = OCR_ASSETS.map((asset) => asset.path);
  if (!cacheStorage?.open) {
    return { ready: false, missing: required, cacheName: OCR_CACHE_NAME, reason: 'cache_storage_unavailable' };
  }
  const cache = await cacheStorage.open(OCR_CACHE_NAME);
  const missing = [];
  for (const path of required) {
    const hit = await cache.match(path);
    if (!hit || hit.ok === false) missing.push(path);
  }
  return { ready: missing.length === 0, missing, cacheName: OCR_CACHE_NAME, reason: missing.length ? 'missing_assets' : null };
}
