import { defineConfig } from "@playwright/test";

const storeFoundation = process.env.STORE_FOUNDATION_E2E === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: storeFoundation ? "http://localhost:3100/sa-en" : "http://localhost:3100/sa-en/checkout",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
