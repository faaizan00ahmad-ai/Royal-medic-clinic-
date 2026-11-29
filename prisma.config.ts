import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

// .env.local (developer secrets, git-ignored) wins over .env.
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: ".env", quiet: true });

const LOCAL = "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable";

// CLI (migrate) uses DIRECT_URL; the app runtime uses DATABASE_URL via the pg adapter.
// The local fallback lets `prisma generate` run in CI/postinstall without any env.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? LOCAL,
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
