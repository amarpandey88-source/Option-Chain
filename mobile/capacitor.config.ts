import type { CapacitorConfig } from "@capacitor/cli";

const cloudUrl = (process.env.OCP_CLOUD_URL || "https://option-chain-pulse-cloud.onrender.com").replace(/\/+$/, "");

const config: CapacitorConfig = {
  appId: "com.optionchainpulse.mobile",
  appName: "Option Chain Pulse",
  webDir: "www",
  server: {
    url: cloudUrl,
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
