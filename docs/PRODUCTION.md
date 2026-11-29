# Shipping Travelog

Notes on getting Travelog into the stores and keeping releases boring.

## Where things stand

The code side is ready for a 1.0:

- Map data and photo credits are shown in the app (OSM attribution on the map, author and licence on every Wikipedia photo, Menu → About for everything else).
- The iOS project has the camera and photo-library usage strings, an `arm64` requirement, the export-compliance flag and a privacy manifest.
- Android release builds are minified and signed from `android/keystore.properties` or CI secrets.
- The desktop app has a real CSP, a sensible window size and only the permissions it needs.
- Icons and splash screens on every platform come from `public/icon.svg`.
- `package.json` holds the one version number. `npm version` copies it to iOS and `Cargo.toml`; Android and Tauri read it directly.
- CI runs the unit tests, the build and a Playwright smoke test on every push. Tags matching `v*` build a draft GitHub release for macOS, Windows and Linux, plus an Android App Bundle.
- The interface is in seven languages. Everything except English and Russian is machine translated (see below).

## One-time setup

These need your accounts, so they can't be done from the repo.

**Web and privacy policy.** Both stores want a public privacy policy URL. The policy ships with the web build at `/privacy.html`, so hosting the PWA covers it. GitHub Pages isn't available for a private repo on the free plan, so `.github/workflows/deploy-web.yml` deploys to Cloudflare Pages instead:

1. `npx wrangler pages project create travelog`
2. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to the repository secrets.
3. Push to `master`. `public/_headers` sets the CSP and cache headers.

**iOS.** Open `ios/App` in Xcode, pick your team, keep automatic signing on, then archive and upload to TestFlight. Answer App Privacy with "Data Not Collected".

**Android.** Create an upload key (the command is in `android/keystore.properties.example`), enable Play App Signing, and fill in the Data safety form ("no data collected or shared"). For CI, add `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.

**Desktop signing.** For a signed and notarized macOS build, add `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` and `APPLE_TEAM_ID`. Windows builds stay unsigned until you get a code signing certificate.

**Store pages.** Texts, keywords and questionnaire answers are in [STORE.md](STORE.md), screenshots in `docs/screens/`. You still need to add a support email.

## Cutting a release

```bash
npm version minor        # or patch / major: bumps, commits and tags
git push --follow-tags
```

The release workflow then builds a draft release with the desktop installers and attaches the `.aab` to the run. Before publishing:

- [ ] CI is green, including the e2e smoke test
- [ ] Backup export and import work on a real build of each platform
- [ ] Map credits and the About screen look right
- [ ] Store screenshots are current (`npm run screenshots`)
- [ ] Release notes written in App Store Connect and Play Console

## Known gaps

- **Translations.** German, French, Spanish, Italian and Portuguese were machine translated. Have a native speaker go over `src/locales.ts` before promoting the app in those languages.
- **Landmarks.** `src/landmarks.ts` covers about 85 countries; the rest just get no landmark line.
- **Auto-update on desktop.** Not wired up. `tauri-plugin-updater` would need a signing key and somewhere to host the update manifest.

## Ideas for later

- Offline detail maps for chosen regions (PMTiles). Needs somewhere to host the tiles.
- Sync between devices with end-to-end encryption. A big piece of work, starting with where the encrypted data lives.
