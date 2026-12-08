import { defineConfig } from "vitest/config";
import path from "path";

// Separate config for integration tests so the default `npm test` can
// exclude them without the exclude flag fighting CLI overrides.
// Run with: npm run test:integration
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/__tests__/integration/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
