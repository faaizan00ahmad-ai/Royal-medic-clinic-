// Local Postgres for development without Docker: PGlite (Postgres in WASM) exposed over TCP.
// Main DB persists in ./.pglite ; shadow DB (needed by `prisma migrate dev`) is in-memory.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const MAIN_PORT = Number(process.env.PGLITE_PORT ?? 5433);
const SHADOW_PORT = Number(process.env.PGLITE_SHADOW_PORT ?? 5434);
const DATA_DIR = process.env.PGLITE_DIR ?? "./.pglite";

const main = await PGlite.create(DATA_DIR);
const shadow = await PGlite.create("memory://");
const servers = [
  new PGLiteSocketServer({ db: main, port: MAIN_PORT, host: "127.0.0.1", maxConnections: 20 }),
  new PGLiteSocketServer({ db: shadow, port: SHADOW_PORT, host: "127.0.0.1", maxConnections: 20 }),
];
for (const s of servers) await s.start();
console.log(
  `[dev-db] main   postgresql://postgres:postgres@127.0.0.1:${MAIN_PORT}/postgres?sslmode=disable (${DATA_DIR})`,
);
console.log(
  `[dev-db] shadow postgresql://postgres:postgres@127.0.0.1:${SHADOW_PORT}/postgres?sslmode=disable`,
);

async function shutdown() {
  for (const s of servers) await s.stop().catch(() => {});
  await main.close();
  await shadow.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
