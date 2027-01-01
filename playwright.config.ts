import { defineConfig, devices } from "@playwright/test";

const tablet = { viewport: { width: 1366, height: 1024 }, hasTouch: true };
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:4747/", timezoneId: "Europe/Berlin", locale: "de-DE", trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], ...tablet } },
    { name: "webkit", use: { ...devices["Desktop Safari"], ...tablet } },
  ],
  webServer: {
    command: "pnpm site && pnpm exec vite preview --mode site --port 4747 --strictPort",
    url: "http://localhost:4747/",
    reuseExistingServer: !process.env.CI,
  },
});
