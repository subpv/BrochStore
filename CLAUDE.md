# BrochStore – notes for Claude

Self-hosted app store for the owner's own Android apps (Juice, Sport, …) for family and friends, who are not technical.
The point of the project: updates install with **zero taps**. Keep that working above everything else.
The owner is not a developer: explain in plain German, copy-paste commands one per code block.

## Layout
- `server/server.mjs` HTTP (web page, `/api/catalog`, `/api/apps/:pkg`, `/apk/*`, `/media/*`, `/brochstore.apk`, `POST /api/hooks/gitea`, admin `/api/status` + `POST /api/sync`).
- `server/src/catalog.mjs` Gitea sync: newest non-draft release with an `.apk` per repo; `store/` folder read at the release tag. State in `$DATA_DIR/catalog.json`; keeps the current and the previous APK.
- `server/src/apk.mjs` reads package/versionCode/versionName/SDKs from the binary manifest (no Android tools).
- `server/web/` the UI (vanilla JS, German). Same page in a browser (download links + "get the app" guide) and in the app (`window.BrochNative` bridge, events via `window.brochEvent`).
- `android/` plain Java app, no Capacitor: `MainActivity` (WebView of `STORE_URL`), `Bridge` (JS interface, only for the store's own origin), `Installer` (download, SHA-256 check, PackageInstaller session with `USER_ACTION_NOT_REQUIRED`, update ownership on 14+, `GENTLE_UPDATE` constraints in background), `InstallReceiver` (result; needs-a-tap → notification when in background), `UpdateWorker` (WorkManager every 4 h).
- Quiet updates only for apps this store installed (installer of record / update owner) on Android 12+. Others get one notification.

## Check your work
- `cd server && npm test` (fake Gitea in `test/fake-gitea.mjs`, real server, end to end)
- `cd server && npm run demo` → http://localhost:8099 with made-up apps; look at it with Playwright at 390×844. Add `window.BrochNative` with an init script to see the app mode.
- `cd android && ./gradlew assembleRelease lintRelease` (needs an Android SDK; `local.properties` with `sdk.dir`).
- Icons: `node branding/build-icons.cjs` after changing `branding/logo.svg`.

## Rules
- Never change a signing key or the package name `dk.maidev.brochstore`; installed apps could no longer update.
- versionCode = major*10000 + minor*100 + patch, must grow with every release.
- The logo's pigeon (`branding/bird.svg`) stays exactly as it is.
- Never commit keystores, tokens or secrets.
