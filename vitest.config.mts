import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  "server-only": fileURLToPath(new URL("./tests/shims/server-only.ts", import.meta.url)),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
          setupFiles: ["tests/setup-env.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/global-setup.ts"],
          env: {
            DATABASE_URL:
              process.env.INTEGRATION_DATABASE_URL ??
              "postgresql://postgres:postgres@127.0.0.1:5444/postgres?sslmode=disable",
            DEV_INLINE_JOBS: "false",
            NODE_ENV: "test",
            // PGlite is a single session: one connection (same as Vercel). A real Postgres CI service keeps 10.
            DB_POOL_MAX: process.env.INTEGRATION_DATABASE_URL ? "10" : "1",
          },
          environment: "node",
          setupFiles: ["tests/setup-env.ts"],
          testTimeout: 60_000,
          hookTimeout: 120_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
