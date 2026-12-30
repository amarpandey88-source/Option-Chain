// Start the single cloud-side watcher as part of the long-running Node server.
// This keeps market monitoring independent of whether the PC or Android app
// is currently open. The build phase is excluded so no live scan runs at build time.
export async function register() {
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Restore broker credentials from the persistent disk before importing
  // broker-adapter / starting the watcher. Render environment variables still
  // take precedence, while values saved through API Keys survive restarts.
  const { loadPersistedBrokerConfig } = await import("./lib/broker-config-store");
  loadPersistedBrokerConfig();

  const { ensureWatcherStarted } = await import("./lib/multi-symbol-watcher");
  ensureWatcherStarted();
}
