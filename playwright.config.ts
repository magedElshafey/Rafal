import { defineConfig } from "@playwright/test";

const storeFoundation = process.env.STORE_FOUNDATION_E2E === "1";

const notificationMode = process.env.NOTIFICATIONS_E2E === "1" || process.argv.some(arg => arg.endsWith("notifications.spec.ts"));

export default defineConfig({
  metadata: {notificationMode},
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: {
    command: "node tests/e2e/server.mjs",
    env: notificationMode ? {NOTIFICATIONS_E2E: "1"} : {},
    url: notificationMode ? "http://localhost:3100/images/payment/tabby.svg" : storeFoundation ? "http://localhost:3100/sa-en" : "http://localhost:3100/sa-en/checkout",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
