import type { MetadataRoute } from "next";
import { APP_URL } from "@/components/site/seo";

export default function robots(): MetadataRoute.Robots {
  // CLIENT DEMO: never indexed.
  const demo = process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1";
  // SITE_NOINDEX=true keeps a live site out of search engines until the clinic launches.
  const production =
    !demo &&
    process.env.SITE_NOINDEX !== "true" &&
    (process.env.VERCEL_ENV === "production" || !process.env.VERCEL_ENV);
  return {
    rules: production
      ? [
          {
            userAgent: "*",
            allow: "/",
            disallow: ["/admin", "/api/", "/appointment/", "/book/return", "/book/mock-checkout"],
          },
        ]
      : [{ userAgent: "*", disallow: "/" }], // preview deployments are never indexed
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
