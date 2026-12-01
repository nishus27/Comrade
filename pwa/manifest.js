/**
 * Single source of truth for the Comrade AI web app manifest.
 * The Vite PWA plugin emits this file during dev and production builds.
 * Caching the app shell does not make camera, speech, or vision features offline.
 */
export const manifest = {
  id: '/',
  name: 'Comrade AI',
  short_name: 'Comrade',
  description:
    'Local-first voice assistant for blind and visually impaired people. Voice, camera, object detection, object search, and printed English reading run on this device. Reading is not navigation assistance.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: '#F6F3EE',
  theme_color: '#0B1F3A',
  lang: 'en-IN',
  dir: 'ltr',
  categories: ['utilities'],
  icons: [
    {
      src: '/icons/icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icons/icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/icons/icon-maskable-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};
