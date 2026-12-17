import path from "path"
import { defineConfig } from "vitest/config"

export default defineConfig({
  oxc: {
    jsx: {
      runtime: "automatic"
    }
  },
  resolve: {
    alias: [
      { find: /^~/, replacement: path.resolve(__dirname, ".") + "/" },
      { find: /^@\//, replacement: path.resolve(__dirname, "@") + "/" }
    ]
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./test/setup.ts"],
    exclude: ["node_modules", "build", ".plasmo", "coverage", "e2e/**"],
    coverage: {
      include: ["utils/**/*.ts"],
      // @ts-expect-error — `all` is a valid Vitest runtime option but missing from v4 CoverageOptions types
      all: true
    }
  }
})
