/*!
 * Ledgerly
 * Copyright (c) 2026 Ogechukwu Onuora. All rights reserved.
 * Original source: https://github.com/subjectiverealityy/ledger-app
 * See the LICENSE file for terms.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Stamped at the top of every built script, so the deployed files always carry the owner's name.
const NOTICE =
  '/*! Ledgerly. Copyright (c) 2026 Ogechukwu Onuora. All rights reserved. Original source: https://github.com/subjectiverealityy/ledger-app */';

// base './' keeps asset paths relative, so the build works on GitHub Pages
// (including project sub-paths), Netlify, Vercel or any static host.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: { banner: NOTICE },
    },
  },
});
