/**
 * Integration DB: INTEGRATION_DATABASE_URL (CI: real Postgres service) or an in-memory
 * PGlite exposed over TCP on port 5444. Migrations are applied fresh on every run.
 */
import { exec } from "node:child_process";
import { promisify } from "node:util";

// Async exec: the in-process PGlite server must keep serving while Prisma migrates.
const run = promisify(exec);

let stop: (() => Promise<void>) | undefined;

export async function setup() {
  let url = process.env.INTEGRATION_DATABASE_URL;
  if (!url) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
    const db = await PGlite.create("memory://");
    const server = new PGLiteSocketServer({ db, port: 5444, host: "127.0.0.1", maxConnections: 20 });
    await server.start();
    stop = async () => {
      await server.stop();
      await db.close();
    };
    url = "postgresql://postgres:postgres@127.0.0.1:5444/postgres?sslmode=disable";
  }
  await run("npx prisma migrate deploy", { env: { ...process.env, DIRECT_URL: url, DATABASE_URL: url } });
  process.env.DATABASE_URL = url;
  return () => undefined;
}

export async function teardown() {
  await stop?.();
}
