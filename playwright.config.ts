import { defineConfig, devices } from "@playwright/test";

// The page loads mappa.js and mapbox.js from the internet (R§5.3). Behind an HTTPS proxy
// (sandbox), the browser goes through it, except for the local server; the proxy re-signs
// TLS, hence ignoreHTTPSErrors. Without HTTPS_PROXY the browser connects directly.
const httpsProxy = process.env.HTTPS_PROXY;
const proxyOptions =
  httpsProxy !== undefined && httpsProxy !== ""
    ? { proxy: { server: httpsProxy, bypass: "localhost,127.0.0.1" }, ignoreHTTPSErrors: true }
    : {};

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // One server process: the passenger counters are shared by all its sessions (plan D10).
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:7777",
    trace: "on-first-retry",
    ...proxyOptions,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm start",
    url: "http://localhost:7777/project/web_graphics/project.html",
    reuseExistingServer: false,
    timeout: 120_000,
    // No VTS_CONFIG: the server reads the repo's copy of the real config.txt.
    env: { VTS_DETERMINISTIC: "1" },
  },
});
