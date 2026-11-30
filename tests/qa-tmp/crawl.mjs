const base = process.argv[2] || "http://localhost:3200";
const sm = await (await fetch(base + "/sitemap.xml")).text();
const urls = [...sm.matchAll(/<loc>([^<]+)/g)].map(m => m[1].replace(/^https?:\/\/[^/]+/, ""));
const titles = new Map(); const descs = new Map();
for (const u of urls) {
  const r = await fetch(base + u); const h = await r.text();
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
  const og = /property="og:image"/.test(h); const tw = /name="twitter:image"/.test(h);
  const ld = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => { try { const j = JSON.parse(m[1]); return [].concat(j["@graph"]||j).map(x=>x["@type"]).join("+"); } catch { return "BADJSON"; } });
  const text = h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
  const dub = [...h.matchAll(/.{0,60}Dublin.{0,40}/g)].map(m => m[0].replace(/\s+/g," "));
  const tels = [...h.matchAll(/href="tel:([^"]*)"/g)].map(m => m[1]);
  const badTel = tels.filter(t => !/^(\+353\d{7,10}|112|999)$/.test(t));
  const flags = [];
  if (r.status !== 200) flags.push("STATUS " + r.status);
  if (title.length > 60) flags.push(`title>${title.length}`);
  if (!desc) flags.push("no desc"); else if (desc.length > 160) flags.push(`desc>${desc.length}`);
  if (!canon) flags.push("no canonical"); if (!og) flags.push("no og:image"); if (!tw) flags.push("no twitter:image");
  if (titles.has(title)) flags.push("DUP title with " + titles.get(title)); titles.set(title, u);
  if (desc && descs.has(desc)) flags.push("DUP desc with " + descs.get(desc)); descs.set(desc, u);
  if (badTel.length) flags.push("badTel " + [...new Set(badTel)].join(","));
  if (dub.length) flags.push("DUBLIN x" + dub.length + ": " + dub.slice(0,2).join(" | "));
  console.log(u, "|", title.slice(0,70), "|", ld.join(",") || "-", "|", flags.join("; ") || "ok");
}
