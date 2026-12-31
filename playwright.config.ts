import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const local = "/opt/pw-browsers/chromium";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 3,
  fullyParallel: true,
  use: {
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    launchOptions: existsSync(local) ? { executablePath: local } : {},
  },
});
