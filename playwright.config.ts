import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4174/pwaint/";

export default defineConfig({
  testDir: "tests",
  use: { baseURL },
  webServer: {
    command:
      "bun run build && bun run preview --host 127.0.0.1 --port 4174 --strictPort --base /pwaint/",
    url: baseURL,
  },
});
