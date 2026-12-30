# Option Chain Pulse — shared PC + Android cloud setup

This release adds a single-owner cloud workspace. The Windows desktop shell and Android APK open the same hosted Next.js app, so both devices read and write the same SQLite database and use the same broker credentials stored on the server's persistent disk.

## 1. Deploy the cloud service

1. Push/merge this branch to `main`.
2. In Render, create a new Blueprint and connect this repository. Render reads `render.yaml`.
3. The Blueprint creates an always-on web service named `option-chain-pulse-cloud` with a persistent disk mounted at `/var/data`. The disk is required because the app stores its SQLite database, broker configuration, and Telegram settings there.
4. During service creation, set these three required secret environment variables:
   - `OCP_ACCESS_PASSWORD`: choose a private password at least 12 characters long. This is the password used by both devices.
   - `OCP_AUTH_SECRET`: generate a random secret with `openssl rand -hex 32`.
   - `OCP_INTERNAL_TOKEN`: generate a different random secret with `openssl rand -hex 32`.
5. Wait for the deploy and open `https://option-chain-pulse-cloud.onrender.com/api/health`. It should return `ok: true`.
6. Open the site and sign in using `OCP_ACCESS_PASSWORD`.

If Render says the service name is unavailable, change the service name in `render.yaml` and update `OCP_PUBLIC_URL`, `mobile/capacitor.config.ts`, and the Android workflow default to the exact HTTPS service URL before building the clients.

## 2. Connect FYERS once

1. Sign in to the cloud app on the Windows PC.
2. Open API Keys → FYERS. Copy the Redirect URL displayed there.
3. In the FYERS API dashboard, set that exact HTTPS Redirect URL on your FYERS app and save it.
4. Re-open API Keys in Option Chain Pulse and use Connect via Fyers Login. The resulting token is stored on the cloud server, not on the PC.
5. The FYERS access token expires according to FYERS' daily token policy. Refresh it from the cloud app using the same registered redirect URL when required.

Do not put FYERS keys, access tokens, the cloud password, or either server secret into GitHub source files.

## 3. Build the Android APK

1. Open GitHub → Actions → **Build Android APK**.
2. Select **Run workflow**.
3. Leave the cloud URL as `https://option-chain-pulse-cloud.onrender.com` (or enter the actual Render URL if you renamed the service).
4. Run the workflow and wait for it to finish.
5. Open the completed run → Artifacts → download `OptionChainPulse-Android-APK`.
6. Extract the ZIP and install `app-debug.apk` on the Android phone. On first install, Android may ask you to allow installation from that source.

This is a debug-signed sideload APK for personal use. A Play Store release or a production-signed APK requires a private Android signing keystore and GitHub Actions secrets; do not commit the keystore.

## 4. Connect the Windows PC app

The packaged Windows app now opens the same cloud URL in its Electron window. Install the cloud-connected Windows release after it is published, then sign in with the same password. Local development remains available on `http://127.0.0.1:3000`.

## 5. What syncs

- Market analysis and AI Trade Agent use the same cloud-hosted server and FYERS connection.
- Trade Journal entries, closures, and performance data are stored in the shared server database.
- Broker credentials and Telegram configuration are saved in the server's persistent data directory.
- The background market watcher runs on the cloud service, so it is not dependent on keeping the Windows PC window open. In cloud mode it monitors all three indices centrally, while browser-side legacy alerts are disabled to avoid duplicate PC/mobile paper entries.
- The central legacy watcher currently uses fixed guardrails: 80% signal confidence, at most two paper entries per index per day, a ₹2,000 daily loss limit per index, and a 15-minute cool-off after a loss. The per-device Alert Settings controls are replaced by a Cloud Alerts indicator in hosted mode.

## Important notes

- The current app is a private single-workspace setup: all devices use the same password and the same journal. It is not a multi-user SaaS account system.
- The old SQLite history in an already-installed PC app's local AppData database is not automatically uploaded by this change. On Windows, back up `%APPDATA%\\OptionChainPulse\\db\\custom.db` before installing the cloud-connected desktop release. Old trades/history will not appear in the cloud Journal unless imported separately.
- The AI Trade Agent remains analysis and paper-trade guidance only. This update does not enable live FYERS order placement.
- Cloud hosting requires an always-on service and a persistent disk. The Render Blueprint uses a paid Starter web service because a sleeping/free ephemeral service is not suitable for continuous market monitoring and persistent data.
- Android is a cloud-connected WebView app and requires an internet connection. Analysis works while the app is open; background SL/target monitoring is performed by the cloud watcher. To receive Android push notifications while the app is closed, an FCM push-notification integration and Firebase project configuration are a separate follow-up.
