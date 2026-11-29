# Travelog Privacy Policy

_Last updated: 2026-11-29_

Travelog is a travel map that keeps your data on your device. This policy covers the web app, the iOS and Android apps and the desktop app.

## What we collect

Nothing. Travelog has no accounts, no analytics, no advertising and no tracking, and it has no server of its own. We cannot see your data, and nobody else can through us.

## Your data on your device

The places, dates, notes, trips and photos you add stay on your device. They are stored encrypted with AES-256-GCM, using a key derived from your passphrase with Argon2id. The passphrase is never stored or sent anywhere. If you forget it, the data cannot be recovered. Keep an encrypted backup.

Backups are files that you export yourself, encrypted with a passphrase you choose. You decide where they go.

## Network requests

To show public information, the app contacts these services directly from your device:

| Service | Why | What it receives |
|---|---|---|
| OpenFreeMap (tiles.openfreemap.org) | Detailed map when you zoom in | The map area on screen |
| Wikipedia / Wikimedia (en./ru.wikipedia.org, upload.wikimedia.org) | A photo of the place you open | The place name |
| flagcdn.com | Country flags | A country code |

Like any web server, these services also see your IP address and the app's user agent. None of the requests contain your notes, photos, your list of places or anything that identifies you. Their own privacy policies apply. If you are offline, the app works without them.

## Permissions

- **Camera / photos** (iOS, Android): only when you add a photo to a place, or save a postcard to your library.

## Children

Travelog does not collect data from anyone, children included.

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Open an issue at https://github.com/undefined-art/travelog/issues.
