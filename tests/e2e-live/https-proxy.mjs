// LIVE-MODE E2E: a small HTTPS front for `next start`, standing in for Vercel's edge. A live
// (production) deployment needs an https APP_URL and sets Secure cookies, so the browser talks to
// https://live.test:3443 (mapped to 127.0.0.1 by Chromium) and this proxy forwards to the app on
// http://127.0.0.1:3200 with the Host header unchanged. Self-signed certificate, made with openssl.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.LIVE_PROXY_PORT ?? 3443);
const TARGET = Number(process.env.LIVE_APP_PORT ?? 3200);
const dir = mkdtempSync(join(tmpdir(), "live-proxy-"));
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "2",
    "-subj",
    "/CN=live.test",
    "-addext",
    "subjectAltName=DNS:live.test",
    "-keyout",
    join(dir, "key.pem"),
    "-out",
    join(dir, "cert.pem"),
  ],
  { stdio: "ignore" },
);

https
  .createServer(
    { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) },
    (req, res) => {
      const up = http.request(
        {
          host: "127.0.0.1",
          port: TARGET,
          method: req.method,
          path: req.url,
          headers: { ...req.headers, "x-forwarded-proto": "https" },
        },
        (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        },
      );
      up.on("error", () => {
        res.writeHead(502);
        res.end("app not ready");
      });
      req.pipe(up);
    },
  )
  .listen(PORT, "127.0.0.1", () =>
    console.log(`[live-proxy] https://live.test:${PORT} -> http://127.0.0.1:${TARGET}`),
  );
