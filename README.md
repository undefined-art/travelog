# Travelog

**Your travels on one private map.**

Mark the countries and cities you have visited, keep photos and notes, watch the fog lift from the world as you explore it, and turn any trip into a postcard. Everything you write is encrypted on your device. No account, no ads, no tracking.

<p>
  <img src="docs/screens/iphone-6.9/1-map.png" width="19%" alt="Map with fog">
  <img src="docs/screens/iphone-6.9/2-stats.png" width="19%" alt="Travel stats">
  <img src="docs/screens/iphone-6.9/3-country.png" width="19%" alt="Country card">
  <img src="docs/screens/iphone-6.9/4-place.png" width="19%" alt="Place card">
  <img src="docs/screens/iphone-6.9/5-postcard.png" width="19%" alt="Postcard">
</p>

## Why Travelog

- **A map, not a form.** The world is the home screen. Tap a country or a city to see your memories there.
- **Fog of war.** Places you have not been to stay hidden; move over the map and your explored world is revealed.
- **Your stats, beautifully.** A mini world map, countries / places / distance, years, and your most visited countries. Share it as an image.
- **Postcards in five styles.** Classic, Polaroid, Stamp, Film and Air mail, with collages when you have several photos.
- **Photo slider, notes, trips.** Group places into trips and see the route line on the map.
- **Detailed map when you need it.** Zoom in and roads, parks and landmarks appear automatically on a good connection; offline you keep the full base map.
- **Seven languages** (English, Russian, German, French, Spanish, Italian, Portuguese), light and dark themes, country names written the way people there write them.

## Private by design

- Everything you add is encrypted on the device (Argon2id key derivation, AES-256-GCM).
- Encrypted backup: export and import a `.travelog` file protected by its own passphrase.
- No analytics and no accounts. Your places, notes and photos never leave the device.
- Optional network lookups only for public data: map tiles (OpenFreeMap), place photos (Wikipedia) and flags (flagcdn.com). These services see the lookup (a place name, a country code, the area on screen), nothing else. Pictures are requested smaller on metered or slow connections.

## Platforms

One codebase: web app (PWA, works offline), iOS and Android (Capacitor), desktop (Tauri).

## Build from source

Needs Node 22.18 or newer.

```bash
npm install
npm run dev        # dev server
npm test           # unit tests (vault, backup, geometry, names, ...)
npm run screenshots   # store screenshots into docs/screens (online)
npm run e2e        # browser smoke test: vault, place, backup, erase, restore (first run: npx playwright install chromium)
npm run build      # type-check + production build into dist/
node scripts/size.mjs   # what the build weighs, by part
```

`dev`, `build` and `test` first run `node scripts/world.ts`, which prepares the world data (`public/world.geojson`, `src/data/world-meta.json`; not committed).

Native shells:

```bash
npm run build && npx cap sync      # then open ios/ or android/ in Xcode / Android Studio
cd src-tauri && cargo tauri dev    # desktop (needs Rust)
```

## Releasing

The version lives in `package.json` only. `npm version patch|minor|major` copies it to iOS and `Cargo.toml` (Android and Tauri read `package.json` directly), commits and tags. Push the tag (`git push --follow-tags`) and `.github/workflows/release.yml` builds draft desktop releases and an Android App Bundle. Signing keys come from repository secrets; for local Android release builds copy `android/keystore.properties.example` to `android/keystore.properties`. Store texts and questionnaire answers are in [docs/STORE.md](docs/STORE.md); the full checklist is in [docs/PRODUCTION.md](docs/PRODUCTION.md), the privacy policy in [public/privacy.html](public/privacy.html) (served at `/privacy.html` with the web app).

## Project layout

- `src/main.ts` lock screen and start-up
- `src/state.ts` shared state (`S`: places, map, theme, filter) and small helpers
- `src/mapview.ts` the map screen: layers, theme, hover, selection, detailed map
- `src/labels.ts` country labels and cluster badges
- `src/views.ts` cards: stats, year, country, spot, place (with postcards)
- `src/editor.ts` add / edit a place
- `src/menu.ts` menu, about & licences, backup export / import
- `src/sheet.ts`, `src/slider.ts`, `src/photos.ts`, `src/countries.ts` card building blocks, sliders, photos, country list
- `src/store.ts` the encrypted vault and backups
- `src/crypto.ts`, `src/kdf.worker.ts` key derivation in a worker
- `src/fog.ts` fog of war canvas
- `src/geo.ts` geometry fixes (date line, Antarctica) and outline simplification
- `src/postcard.ts` postcards and the share image
- `src/detail.ts` detailed map style
- `src/net.ts` connection quality checks

## License

MIT, see [LICENSE](LICENSE). Map data © OpenStreetMap contributors (ODbL); other data and library credits are in the app under Menu → About.
