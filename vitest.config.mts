import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Pure TypeScript only (docs/app.md, C1); no DOM, no network.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
