# Ledgerly (UI/UX prototype)

An expenses / income logging app prototype: pick an item, enter price and quantity on an on-screen keypad, and review entries, daily totals and monthly/yearly totals per ledger. It's a front-end demo only, with no backend.

- After three intro screens, you name your first ledger, choose whether it tracks income or expenses, and pick its currency, then the app opens on that ledger, with no account needed. Tap **Add Entry** to log something. You can create an account or sign in from Settings with an email and a 6-digit code; a new account takes over the ledgers you've already made. It's a prototype: no email is sent (the code is shown on screen) and accounts only exist in this browser. You can link up to 3 emails, and several accounts can share one browser, each with its own ledgers.
- Tap **Demo** (small underlined text at the bottom of the screen) to explore pre-filled data covering three years and several currencies. Nothing in the demo touches your real data.
- Everything you log is saved in your browser's `localStorage` (keys start with `ledgerly-demo:`). Settings can download one or more ledgers as a CSV spreadsheet for analysis.
- Ledgers can't be deleted one by one, only archived (in Settings). Archived ledgers keep their data, can still be downloaded, and can be unarchived at any time. Deleting an account deletes all of its ledgers.
- It can be added to a phone's home screen, where it opens full-screen with its own icon (`public/` holds the icons and `manifest.webmanifest`). On iPhone, the home-screen app keeps its data separately from Safari.
- The built app keeps an offline copy of itself (`public/sw.js`, registered in `src/main.jsx`), so it opens with no or slow internet. When online it checks for a new version for up to 3 seconds on each launch. The offline copy holds only the app's files, never the ledgers; files left over from older versions are removed once a newer version has loaded.
- The fonts (Manrope, Space Mono) come with the app from the Fontsource packages, so they work offline too. Currency symbols such as ₦, ₵ and ₹ are drawn with Noto Sans (`src/currency-symbols.css`), so they look the same on every device.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
```

## Build and host

```bash
npm run build    # outputs ./dist
npm run preview  # serve the build locally
```

`dist/` is a plain static site with relative paths, so it works on GitHub Pages (also from a repo sub-path), Netlify, Vercel, Cloudflare Pages or any static host.

**GitHub Pages quick route:** build, then publish the contents of `dist/` to a `gh-pages` branch (or use any Pages deploy action). Set the Pages source to that branch.

## Notes

- Built with React 18, Vite, Tailwind CSS v4 and lucide-react.
- `src/Ledgerly.jsx` is the whole app. It was written as a Claude artifact that used `window.storage`; `src/storage.js` recreates that small API on top of `localStorage`, so the app code is unchanged.
- It's a prototype: no tests, accessibility audit or error reporting.

## License

Copyright (c) 2026 Ogechukwu Onuora. All rights reserved. See [LICENSE](LICENSE).
