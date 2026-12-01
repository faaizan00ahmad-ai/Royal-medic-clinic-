// Creates .env.local with fresh random secrets for local development.
// Never prints secrets. Refuses to overwrite an existing file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

if (existsSync(".env.local")) {
  console.log(".env.local already exists; leaving it unchanged.");
  process.exit(0);
}
const b64 = () => randomBytes(32).toString("base64");
const pw = randomBytes(18).toString("base64url");
let text = readFileSync(".env.example", "utf8")
  .replace('DATA_ENCRYPTION_KEYS="k1:REPLACE_WITH_32_BYTE_BASE64"', `DATA_ENCRYPTION_KEYS="dev1:${b64()}"`)
  .replace(
    /^(TOKEN_HMAC_SECRET|MANAGE_TOKEN_SECRET|SESSION_SECRET|IP_HASH_SALT|CRON_SECRET)=REPLACE$/gm,
    (_m, k) => `${k}=${b64()}`,
  )
  .replace(/^SEED_OWNER_PASSWORD=$/m, `SEED_OWNER_PASSWORD=${pw}`);
text = `# Local development secrets. Git-ignored. The seeded OWNER password is SEED_OWNER_PASSWORD below.\n${text}`;
writeFileSync(".env.local", text, { mode: 0o600 });
console.log("Created .env.local with fresh secrets (values not printed).");
