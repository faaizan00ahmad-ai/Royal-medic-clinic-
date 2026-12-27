// Serves the Flutter web build on :4600 and forwards /api/* to SITE (default: the demo site).
// Usage: SITE=http://localhost:3000 node serve.mjs <path-to>/mobile/build/web
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const root = process.argv[2];
const site = process.env.SITE ?? "https://royal-medics-client-demo.vercel.app";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".otf": "font/otf", ".ttf": "font/ttf", ".css": "text/css" };
http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await fetch(site + req.url, { method: req.method, headers: { "content-type": req.headers["content-type"] ?? "application/json" }, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const h = {}; for (const k of ["content-type", "retry-after"]) if (r.headers.get(k)) h[k] = r.headers.get(k);
    res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let p = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, "index.html");
  res.writeHead(200, { "content-type": types[path.extname(p)] ?? "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(4600, () => console.log("ready"));
