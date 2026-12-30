import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 100000,
  expect: { timeout: 35000 },
  use: {
    channel: process.env.PW_CHANNEL || "chrome",
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3140",
    screenshot: "only-on-failure",
  },
});
