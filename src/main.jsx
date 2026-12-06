import React from 'react';
import { createRoot } from 'react-dom/client';
import { installStorage } from './storage.js';
import './index.css';

installStorage();

// Import after the storage shim is installed.
import('./Ledgerly.jsx').then(({ default: Ledgerly }) => {
  createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <Ledgerly />
    </React.StrictMode>
  );
});

// Offline cache (public/sw.js): keeps a copy of the app on the device so it opens without internet
// or when the browser can't restore it. Only in the built app, so it never gets in the way in dev.
const registerServiceWorker = async () => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
    // The files this visit already loaded (scripts, styles, fonts) came before the cache existed,
    // so save them now; otherwise the next launch with no internet would be missing them.
    const loaded = performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .filter((u) => u.startsWith(location.origin) || u.startsWith('https://fonts.g'));
    const cache = await caches.open('ledgerly-v1'); // same name as CACHE in public/sw.js
    const saveCopy = async (u) => {
      if (await cache.match(u)) return;
      const response = await fetch(u, { mode: u.startsWith(location.origin) ? 'same-origin' : 'no-cors' });
      if (response.ok || response.type === 'opaque') await cache.put(u, response);
    };
    await Promise.all(loaded.map((u) => saveCopy(u).catch(() => {})));

    // Clean-up: built files get a new name on every deploy, so any saved file in assets/ that this
    // version didn't load belongs to an older version. (The page, icons and fonts keep their names
    // and are replaced in place, so they're left alone.)
    const inUse = new Set(loaded);
    const assetsPath = new URL('./assets/', location.href).href;
    const saved = await cache.keys();
    await Promise.all(saved.filter((req) => req.url.startsWith(assetsPath) && !inUse.has(req.url)).map((req) => cache.delete(req)));
  } catch (e) {
    // No offline cache: the app still works online.
  }
};
window.addEventListener('load', () => setTimeout(registerServiceWorker, 2000));
