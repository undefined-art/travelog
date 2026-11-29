# Travelog

**Your world starts in the fog. Go clear it.**

A private travel journal that lives on a map. Pin the places you've been, add photos and a few words, and watch the world open up. No account, no ads, no tracking.

<p>
  <img src="docs/screens/iphone-6.9/1-map.png" width="19%" alt="World map with fog">
  <img src="docs/screens/iphone-6.9/2-stats.png" width="19%" alt="Travel stats">
  <img src="docs/screens/iphone-6.9/3-country.png" width="19%" alt="Country card">
  <img src="docs/screens/iphone-6.9/4-place.png" width="19%" alt="Place card">
  <img src="docs/screens/iphone-6.9/5-postcard.png" width="19%" alt="Postcard">
</p>

## Why you might like it

- **Fog of war.** Every new country clears a bit more of the map.
- **Postcards.** Turn any place into one, in five styles.
- **Bragging rights.** Countries, places, distance and years, ready to share as an image.
- **Yours only.** Notes and photos are encrypted on your device with your passphrase.
- **Everywhere.** Web, iOS, Android and desktop, in seven languages.

The app fetches map tiles, place photos and flags online. Those services see what's looked up, never your journal. Details in the [privacy policy](public/privacy.html).

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

On phones: `npm run build && npx cap sync`, then open `ios/` or `android/`. On desktop: `npm run tauri dev` (needs Rust).

## License

[MIT](LICENSE). Map data © OpenStreetMap contributors (ODbL). More credits in the app under Menu → About.
