import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./pruebas",
  reporter: [["list"], ["html", { open: "never", outputFolder: "reporte" }]],
  use: { baseURL: "http://localhost:4400", screenshot: "only-on-failure", trace: "retain-on-failure" },
  projects: [{ name: "Chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: { command: "node servidor.mjs", url: "http://localhost:4400", reuseExistingServer: true, timeout: 30_000 },
});
