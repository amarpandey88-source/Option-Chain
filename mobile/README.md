# Android build

The Android client is a Capacitor wrapper around the deployed Option Chain Pulse cloud workspace. It uses the shared cloud backend rather than maintaining a separate market-data connection on the device.

## Build an installable APK

The repository workflow **Build Android APK** creates a debug APK:

- GitHub Actions: Actions → Build Android APK → Run workflow
- `cloud_url`: public HTTPS URL of the deployed cloud server (default: `https://option-chain-pulse-cloud.onrender.com`)
- Artifact: `OptionChainPulse-Android-APK`
- APK path in the workflow: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`

The workflow is also triggered by changes under `mobile/**` on the main branch. The APK is an installable debug build; it is not a Play Store-signed release.
