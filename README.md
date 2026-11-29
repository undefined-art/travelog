# Travelog

A travel journal that lives on a map, and stays on your device.

Pin the cities you've been to, add photos and a note, and watch the fog clear as you see more of the world. Everything is encrypted locally with a passphrase only you know. No account, no ads, no tracking.

<p>
  <img src="docs/screens/iphone-6.9/1-map.png" width="19%" alt="World map with fog">
  <img src="docs/screens/iphone-6.9/2-stats.png" width="19%" alt="Travel stats">
  <img src="docs/screens/iphone-6.9/3-country.png" width="19%" alt="Country card">
  <img src="docs/screens/iphone-6.9/4-place.png" width="19%" alt="Place card">
  <img src="docs/screens/iphone-6.9/5-postcard.png" width="19%" alt="Postcard">
</p>

## What it does

- The map is the home screen. Tap a country label or a pin to open its card.
- Countries you haven't visited stay under fog. Move the pointer around to peek.
- Stats: countries, places, distance and years, with a small world map you can share as an image.
- Postcards in five styles (Classic, Polaroid, Stamp, Film, Air mail), with a collage when a place has several photos.
- Trips connect their places with a route line.
- Zoom in on a decent connection and a detailed map with roads, parks and landmarks fades in. Offline you still have the full world map.
- English, Russian, German, French, Spanish, Italian and Portuguese. Light and dark themes. Country names are shown the way locals write them.

## Privacy

Places, notes and photos are encrypted on the device (Argon2id + AES-256-GCM) and never uploaded. Backups are `.travelog` files with their own passphrase.

The app makes a few requests for public data: map tiles from OpenFreeMap, place photos from Wikipedia and flags from flagcdn.com. Those services see what's being looked up (an area of the map, a place name, a country code) and nothing else. The full policy is in [public/privacy.html](public/privacy.html).

## Running it

You need Node 22.18 or newer.

```bash
npm install
npm run dev
```

Other scripts:

| Command | What it does |
|---|---|
| `npm test` | Unit tests (vault, backups, geometry, names, translations) |
| `npm run e2e` | Playwright smoke test. Run `npx playwright install chromium` the first time |
| `npm run build` | Type check and production build into `dist/` |
| `npm run screenshots` | Regenerates the store screenshots in `docs/screens/` (needs network) |
| `node scripts/size.mjs` | Build size by part |

`dev`, `build` and `test` run `scripts/world.ts` first. It generates `public/world.geojson` and `src/data/world-meta.json`, which aren't committed.

### Mobile and desktop

The same web code runs in Capacitor on iOS and Android and in Tauri on the desktop.

```bash
npm run build && npx cap sync   # then open ios/ or android/ in Xcode or Android Studio
npm run tauri dev               # desktop, needs Rust
```

## Releasing

The version number lives in `package.json`:

```bash
npm version minor
git push --follow-tags
```

`npm version` updates the iOS project and `Cargo.toml` too, and the pushed tag triggers a draft GitHub release with desktop builds and an Android bundle. Signing setup, store copy and the release checklist are in [docs/PRODUCTION.md](docs/PRODUCTION.md) and [docs/STORE.md](docs/STORE.md).

## Code map

| File | |
|---|---|
| `src/main.ts` | Lock screen and startup |
| `src/state.ts` | Shared state (`S`) and small helpers |
| `src/mapview.ts` | Map screen: layers, theme, hover, selection, detail map |
| `src/labels.ts` | Country labels and cluster badges |
| `src/views.ts` | Cards for stats, years, countries and places |
| `src/editor.ts` | Add and edit a place |
| `src/menu.ts` | Menu, About screen, backup export and import |
| `src/sheet.ts`, `slider.ts`, `photos.ts`, `countries.ts` | Card parts, sliders, photos, country list |
| `src/store.ts`, `crypto.ts`, `kdf.worker.ts` | Encrypted storage and key derivation |
| `src/fog.ts` | Fog of war |
| `src/geo.ts` | Geometry fixes for a flat map and outline simplification |
| `src/postcard.ts` | Postcards and the stats image |
| `src/detail.ts` | Detail map style |
| `src/i18n.ts`, `locales.ts` | Translations |

## License

MIT, see [LICENSE](LICENSE). Map data © OpenStreetMap contributors (ODbL). Other credits are in the app under Menu → About.
