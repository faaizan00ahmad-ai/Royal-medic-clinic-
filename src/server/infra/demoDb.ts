import "server-only";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { DEMO_ADMIN, demoSkip2fa } from "./demo";
import { log } from "./logger";

/**
 * CLIENT DEMO BRANCH ONLY: an embedded Postgres (PGlite, WASM) inside the server process,
 * exposed on a private 127.0.0.1 port so the unchanged Prisma pg adapter can use it.
 * On first use it applies prisma/migrations/*.sql and runs the normal seed (real clinic
 * content; demo-length questionnaires; demo admin user). Where the data lives:
 *   DEMO_DB_DIR set     -> that folder (persistent)
 *   next build          -> memory (each build worker gets its own copy)
 *   on Vercel           -> /tmp (kept while the instance is warm; a cold start resets it)
 *   local next dev/start-> ./.pglite-demo (persistent between restarts)
 */
type Started = { url: string };
const g = globalThis as unknown as { __demoDb?: Promise<Started> };

function dataDir(): string {
  if (process.env.DEMO_DB_DIR) return process.env.DEMO_DB_DIR;
  if (process.env.NEXT_PHASE === "phase-production-build") return "memory://";
  if (process.env.VERCEL) return "/tmp/royal-medics-demo-db";
  return join(process.cwd(), ".pglite-demo");
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const addr = s.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      s.close(() => resolve(port));
    });
  });
}

async function start(): Promise<Started> {
  const t0 = Date.now();
  const { PGlite } = await import("@electric-sql/pglite");
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  const dir = dataDir();
  if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
  const pg = await PGlite.create(dir);

  // Migrations: every prisma/migrations/<name>/migration.sql once, in name order.
  await pg.exec(
    `CREATE TABLE IF NOT EXISTS "_demo_migrations" (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())`,
  );
  const applied = new Set(
    (await pg.query<{ name: string }>(`SELECT name FROM "_demo_migrations"`)).rows.map((r) => r.name),
  );
  const migDir = join(process.cwd(), "prisma", "migrations");
  const names = readdirSync(migDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const name of names) {
    if (applied.has(name)) continue;
    await pg.exec(readFileSync(join(migDir, name, "migration.sql"), "utf8"));
    await pg.query(`INSERT INTO "_demo_migrations" (name) VALUES ($1)`, [name]);
  }

  const port = await freePort();
  const server = new PGLiteSocketServer({ db: pg, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`;

  // Seed (idempotent) through Prisma, exactly as `npm run db:seed` does.
  const seeded = (await pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM "User"`)).rows[0]?.n ?? 0;
  if (!seeded) {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const { PrismaClient } = await import("@/generated/prisma/client");
    const { runSeed } = await import("../../../prisma/seed/run");
    const seedDb = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1 }) });
    try {
      await runSeed(seedDb, {
        publish: true,
        require2fa: !demoSkip2fa(),
        questionnaireFile: "questionnaires-demo.json",
        owner: { ...DEMO_ADMIN, weakAllowed: true }, // demo login is "admin" / "edu" (DEMO.md),
        log: () => {},
      });
    } finally {
      await seedDb.$disconnect();
    }
  }
  log.info("demo_db.ready", { dir, ms: Date.now() - t0 });
  return { url };
}

/** Starts the embedded database once per server process and returns its connection URL. */
export function ensureDemoDatabase(): Promise<Started> {
  g.__demoDb ??= start().catch((e) => {
    g.__demoDb = undefined;
    throw e;
  });
  return g.__demoDb;
}
