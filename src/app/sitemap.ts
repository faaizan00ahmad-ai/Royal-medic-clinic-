import type { MetadataRoute } from "next";
import { getServices } from "@/server/domain/content";
import { OLD_PACKAGE_REDIRECTS, MOVED_SERVICES, PACKAGES } from "@/content/packages";

const APP_URL = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const services = await getServices().catch(() => []);
  const now = new Date();
  const stat = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({
    url: `${APP_URL}${path}`,
    lastModified: now,
    priority,
  });
  return [
    stat("/", 1),
    stat("/services", 0.9),
    stat("/prices", 0.8),
    stat("/evening-weekend-gp-waterford", 0.8),
    stat("/about", 0.7),
    stat("/contact", 0.7),
    stat("/faqs", 0.6),
    stat("/packages", 0.9),
    ...PACKAGES.map((p) => stat(`/packages/${p.slug}`, 0.7)),
    ...services
      .filter((s) => !(s.slug in OLD_PACKAGE_REDIRECTS) && !MOVED_SERVICES.has(s.slug))
      .map((s) => ({
        url: `${APP_URL}/services/${s.slug}`,
        lastModified: new Date(s.updatedAt),
        priority: s.bookableOnline ? 0.8 : 0.6,
      })),
    stat("/privacy", 0.2),
    stat("/terms", 0.2),
    stat("/cookies", 0.2),
    stat("/cancellation-policy", 0.2),
    stat("/accessibility", 0.2),
  ];
}
