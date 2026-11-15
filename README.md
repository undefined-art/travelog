# Travelog

A private travel map. Mark places, add photos and notes, see stats, postcards and a fog over what you have not seen yet.
Everything is encrypted on the device (Argon2id + AES-GCM). The base map is bundled and works offline; the detailed map, place photos and flags are loaded from the network when available.

TypeScript + Vite + MapLibre. Runs as a web app (PWA), an iOS/Android app (Capacitor) and a desktop app (Tauri).

## Commands

Needs Node 22.18 or newer.

```bash
npm install
npm run dev        # dev server
npm test           # unit tests (vault, backup, geometry, names, ...)
npm run build      # type-check + production build into dist/
node scripts/size.mjs   # what the build weighs, by part
```

`dev`, `build` and `test` first run `node scripts/world.ts`. It turns `world-atlas` into the files the app needs and
writes them to places that are **not** committed: `public/world.geojson`, `src/data/world-meta.json`.

`scripts/cities.mjs` and `scripts/countries.mjs` are one-off generators; their results (`src/data/cities.csv`,
`src/data/countries.json`) are committed.

## Native shells

```bash
npm run build && npx cap sync      # then open ios/ or android/ in Xcode / Android Studio
cd src-tauri && cargo tauri dev    # desktop (needs Rust)
```

## Layout

- `src/main.ts` – the map screen, cards, editor, menu
- `src/store.ts` – the encrypted vault, backup export/import (`.travelog`)
- `src/crypto.ts`, `src/kdf.worker.ts` – key derivation in a worker
- `src/fog.ts` – the fog of war canvas
- `src/geo.ts` – fixes world-atlas geometry for a flat map (date line, Antarctica) and simplifies outlines
- `src/detail.ts` – the optional detailed map style (OpenFreeMap tiles)
- `src/dialog.ts` – in-app passphrase/confirm dialogs and toasts (webviews have no `prompt()`)

## Privacy

No analytics, no accounts. Your places, notes and photos never leave the device and are stored encrypted.
The app does contact three public hosts to look things up (all listed in the page's Content-Security-Policy):
OpenFreeMap (tiles of the detailed map, when you zoom in), Wikipedia/Wikimedia (a photo for the place name you open) and
flagcdn.com (flags). They see those lookups (country codes, place names, the area on screen), nothing else.
On a metered or slow connection (data saver, 2G/3G, cellular; Chrome/Android only) pictures are requested smaller,
and the detailed map is only used while the connection is up and not 2G/data saver (it switches itself on and off).
