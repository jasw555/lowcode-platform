import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["packages/**/__tests__/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: [
        "packages/*/src/**/*.{ts,tsx}",
        "packages/materials/*.{ts,tsx}",
        "packages/materials/basic/**/*.{ts,tsx}",
        "packages/editor-materials/**/*.{ts,tsx}"
      ],
      exclude: ["**/*.d.ts", "**/main.tsx", "**/__tests__/**"]
    }
  }
});
