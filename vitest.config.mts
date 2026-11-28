import "dotenv/config";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src"), "server-only": path.resolve(import.meta.dirname, "tests/server-only-stub.ts") } },
  test: {
    environment: "node",
    projects: [
      { extends: true, test: { name: "unit", include: ["src/**/*.test.ts"] } },
      // Database tests share tables (each in a rolled-back transaction): one file at a time, so they never wait on each other's locks.
      // They need the seeded DEMO database: TEST_DATABASE_URL when DATABASE_URL points at real data.
      { extends: true, test: { name: "db", include: ["tests/**/*.test.ts"], fileParallelism: false, testTimeout: 30_000, env: { DATABASE_URL: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || "" } } },
    ],
  },
});
