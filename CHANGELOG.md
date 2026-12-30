# Changelog

## [1.0.29] - 2026-12-30

### Added
- Added a shared cloud workspace with a single private login used by the Windows desktop app and Android client.
- Added a Render Blueprint and Docker deployment for an always-on Node.js server with persistent SQLite storage, server-side broker credentials, and cloud background monitoring.
- Added an Android Capacitor project and GitHub Actions workflow that builds an installable debug APK against the hosted cloud URL.
- Packaged Windows builds now open the same cloud workspace; local development continues to use the local Next.js server.
- FYERS OAuth now advertises and uses the hosted HTTPS callback URL in cloud mode.

### Security and compatibility
- Protected app pages and API routes with an HTTP-only signed session cookie. Background watcher API calls use a separate server-only internal token.
- Cloud setup requires an owner password, session signing secret, internal API secret, and persistent disk.
- Existing PC-local SQLite history is not auto-imported into the cloud database; keep a backup before moving to the cloud-connected desktop build.
- Android push notifications while the app is closed still require a separate Firebase Cloud Messaging integration.

### Safety
- AI Trade Agent remains signal and paper-trade guidance only. This update does not enable live broker order placement.

## [1.0.28] - 2026-12-24

### Added
- Added an AI Trade Agent tab scanning SENSEX, NIFTY and BANKNIFTY with real FYERS 3-minute and 5-minute candles.
- Added explainable 3m/5m technical alignment, option-chain PCR/OI confirmation, stale-data and quote-mismatch blockers, plus option-premium Entry/SL/Targets.
- Added desktop, in-app, sound and configured Telegram alerts for newly confirmed Agent signals.
- Added an explicit Paper Trade action that writes a simulated position to the existing Trade Journal. The Agent does not call any broker order-placement API.

### Safety
- The Agent requires a FYERS connection and verified live broker data; it does not fall back to estimated Yahoo option-chain values or synthetic candles.
- Paper-trade guidance is only available after the 3m and 5m signals align on consecutive scans and liquidity/data-quality checks pass.
- All real order execution remains disabled.


All notable changes to **Option Chain Pulse** are documented here, newest
version first.

This file is the single source of truth for two things:
1. The in-app **Help → What's New** section (read via `/api/changelog`).
2. The Windows auto-updater's "Update ready" dialog, which shows
   `info.releaseNotes` — the description text you paste when publishing a
   GitHub Release.

**Workflow when you cut a release:** write what changed under `## [Unreleased]`
as you go. When you're ready to publish a version, rename that heading to
`## [x.y.z] - YYYY-MM-DD` (today's date), start a fresh empty `## [Unreleased]`
above it, then copy the same bullet list into the GitHub Release's
description box when you publish the tag. That keeps the in-app changelog,
the GitHub Release page, and the update-downloaded dialog all saying the
exact same thing.

Format per entry: `## [version] - YYYY-MM-DD` followed by a bullet list.

## [Unreleased]

## [1.0.27] - 2026-11-27
- Trade Journal: hover over a trade's symbol to see its values: entry/SL/targets, confidence, the market at entry (time, VIX, PCR, GEX, IV, signal quality, reward:risk), the signal factors, and the exit details. Trades opened before 1.0.26 show what was saved at the time and note that entry context wasn't recorded.

## [1.0.26] - 2026-11-27
- Every fired trade now stores the market context it was opened in (time of day, VIX, PCR, GEX, IV, regime, smart-signal quality, stability, reward:risk). Once 40+ closed broker-mode trades carry context, confidence gets a small bounded nudge from how similar past trades did (time-of-day band, VIX band, signal quality): -5 for a clearly losing bucket, +3 for a clearly winning one, never more than -10/+5 in total. Nothing changes before that.
- Background-watcher trades now go through the same learning layers (confidence calibration, situational nudge, trade reference) as the dashboard. Before, they skipped them.
- Added /api/trade-reference/stats to see what the app has learned so far.

## [1.0.25] - 2026-11-26
- Re-release of 1.0.24. The 1.0.24 GitHub Release was published by hand before the Windows build finished, so it has no installer or update file and the in-app updater can't use it. Contains the same fix: background-watcher trades now get the breakeven stop-loss (SL moves to entry at 50% of Target 1).

## [1.0.24] - 2026-11-25
- Fixed: trades fired by the background watcher (the symbols not currently open on the dashboard) never got the breakeven stop-loss. They now follow the same rule as the dashboard: once premium covers 50% of the distance to Target 1, the SL moves to entry. The new SL is saved to the journal, you get a Telegram/desktop alert when it moves, and a breakeven exit is labelled as such.

## [1.0.23] - 2026-11-20
- Added a signal log: every broker-mode signal (including ones the smart engine blocked) is now recorded with its factors, and its 15/30/60-minute outcome is filled in automatically, so signal accuracy can be measured.
- Added /api/signal-log/stats for hit-rate breakdowns by smart verdict, quality, regime, hour, confidence band and blocker.

## [1.0.21] - 2026-11-11
- Show the saved exit premium as LTP after a trade closes.
- Estimate Fyers charges for historical and automatically closed trades, and use net P&L for journal totals and win/loss summaries.
- Let users enter actual charges when manually closing a trade; keep the new estimate flag compatible with existing databases.

## [1.0.20] - 2026-11-11
- Publish the Windows installer and `latest.yml` from a fresh release tag so packaged users can receive app updates.

## [1.0.19] - 2026-11-04
- Included the Fyers WebSocket/API usage reduction changes in the published application build.
- Added the missing Windows release assets needed by the Electron auto-updater workflow.

## [1.0.18] - 2026-11-04
- Added Fyers WebSocket live LTP integration.
- Reduced REST API usage through caching and throttling.
- Made background monitoring safer.

## [1.0.17] - 2026-11-04
- Added Quantity, Gross Profit, Trading Charges and Net Profit/Loss columns to the Trade Journal, with charges deducted from gross profit using Net Profit = Gross Profit - Trading Charges.
- Added XLS export and a print-ready PDF view for the filtered Trade Journal.

## [1.0.16] - 2026-11-03
- Added a bundled Pandas/PyInstaller worker for option-chain Greeks and rolling signal calculations.
- Integrated Pandas enrichment into option-chain responses with graceful fallback when the worker is unavailable.
- Updated Windows build scripts and packaging metadata to include the Python worker in installer builds.

## [1.0.15] - 2026-10-13
- Limit Market Trend charts to the latest 7 days and make the chart list vertically scrollable.

## [1.0.14] - 2026-10-05
- Keep market and trade-status refreshes active while the app is minimized.
- Prevent overlapping background multi-symbol watcher scans.
- Bound the in-memory history used to suppress duplicate winning-trade celebrations.

## [1.0.13] - 2026-09-30
- Added persistent 5m, 15m and 30m RSI dashboard trend history.
- Added a possible trend-reversal warning when 5-minute momentum turns against a confirmed 15/30-minute trend.
- Added winning-trade celebration sounds for profitable automatic, manual and background-monitored exits.
- Improved Trade Journal custom date ranges with validated, inclusive India-time boundaries.
- Ensure the Windows release is made public after installer and updater assets finish uploading.

## [1.0.12] - 2026-09-30
- Persisted Spot, PCR and India VIX history across app restarts, with date/time shown on chart hover

## [1.0.11] - 2026-09-30
- Display the current app version beside the app name in the dashboard header

## [1.0.10] - 2026-09-28
- Fixed the release packaging flow by publishing a clean Windows installer release with the required GitHub updater metadata
- Added the Trade Journal custom date range filter for selective historical review
- Kept the app version bump aligned so users on 1.0.8/1.0.9 receive a real update prompt

## [1.0.9] - 2026-09-28
- Added a custom date range filter to the Trade Journal for selective historical review
- Bumped the app version to trigger a real update prompt for users still on 1.0.8

## [1.0.8] - 2026-09-28
- Made background trade monitoring broker-only so estimated NSE/Yahoo data can never create trade candidates

## [1.0.7] - 2026-09-25
- Restored a visible app guide inside Help & What's New explaining data modes, Smart Signal logic, trade-entry filters, risk guards, and exit conditions

## [1.0.6] - 2026-09-25
- Added a celebration sound when a winning trade reaches Target 1, respecting the existing alert sound setting

## [1.0.5] - 2026-09-25
- Refreshed Help & What's New with release summaries, searchable updates, clearer status signals, and responsive presentation

## [1.0.4] - 2026-09-25
- Fixed the Check for Updates button overlapping the header controls by moving it into the responsive toolbar

## [1.0.3] - 2026-09-25
- Added a dedicated Smart Signal tab for focused signal analysis
- Added automatic update checking and background download support for Windows
- Documented the Smart Signal and update changes in Help -> What's New

## [1.0.1] - YYYY-MM-DD
<!-- fill in the real release date above -->
- Added automatic update checking and background download via GitHub
  Releases (electron-updater), with a restart prompt once a new version is
  ready
- Windows packaging fixes: Next.js now runs in-process inside Electron
  instead of re-spawning the app's own .exe, Prisma's native engine is
  bundled correctly for a Windows build made on any OS, and build scripts
  were made cross-platform (no more `cp`/`tee` shell-only syntax)
