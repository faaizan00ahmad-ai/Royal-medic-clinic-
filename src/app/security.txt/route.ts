import { env } from "@/server/infra/env";

/** RFC 9116: where to report a security problem. Built once per deploy; Expires is a year after the build. */
export const dynamic = "force-static";

export function GET() {
  const site = env().APP_URL.replace(/\/$/, "");
  const expires = new Date(Date.now() + 365 * 86400_000).toISOString();
  const body = [
    "Contact: mailto:info@royalclinicmedics.ie",
    `Expires: ${expires}`,
    "Preferred-Languages: en",
    `Canonical: ${site}/.well-known/security.txt`,
    `Policy: ${site}/privacy`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
