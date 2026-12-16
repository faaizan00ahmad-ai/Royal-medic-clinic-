import type { MetadataRoute } from "next";

const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  // CLIENT DEMO: never indexed.
  const demo = process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1";
  const production = !demo && (process.env.VERCEL_ENV === "production" || !process.env.VERCEL_ENV);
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
