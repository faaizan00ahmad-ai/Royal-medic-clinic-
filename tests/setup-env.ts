// Deterministic test secrets (never used outside tests).
process.env.DATA_ENCRYPTION_KEYS ??=
  "k2:" + Buffer.alloc(32, 2).toString("base64") + ",k1:" + Buffer.alloc(32, 1).toString("base64");
process.env.TOKEN_HMAC_SECRET ??= "test-token-hmac-secret-test-token-hmac";
process.env.MANAGE_TOKEN_SECRET ??= "test-manage-token-secret-test-manage-tok";
process.env.SESSION_SECRET ??= "test-session-secret-test-session-secret";
process.env.IP_HASH_SALT ??= "test-ip-salt";
process.env.CRON_SECRET ??= "test-cron-secret";
process.env.APP_URL ??= "http://localhost:3000";
