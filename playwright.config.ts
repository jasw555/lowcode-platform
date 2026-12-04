import { defineConfig, devices } from "@playwright/test";

const chromiumExecutablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const isDevelopment = process.env.PLAYWRIGHT_SERVER_MODE === "development";
const E2E_PORT = Number(process.env.PLAYWRIGHT_TEST_PORT ?? (isDevelopment ? 5175 : 5174));
if (!Number.isInteger(E2E_PORT) || E2E_PORT < 1 || E2E_PORT > 65_535) {
  throw new Error("PLAYWRIGHT_TEST_PORT 必须是有效端口号");
}

export default defineConfig({
  testDir: "./packages/editor/e2e",
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    screenshot: "only-on-failure",
    trace: "on-first-retry"
  },
  webServer: {
    command: isDevelopment
      ? `pnpm --filter @low-code/editor dev --host 127.0.0.1 --port ${E2E_PORT}`
      : `pnpm --filter @low-code/editor build && pnpm --filter @low-code/editor preview --host 127.0.0.1 --port ${E2E_PORT}`,
    url: `http://127.0.0.1:${E2E_PORT}`,
    reuseExistingServer: false,
    timeout: 120_000
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutablePath === undefined
          ? {}
          : { launchOptions: { executablePath: chromiumExecutablePath } })
      }
    },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } }
  ]
});
