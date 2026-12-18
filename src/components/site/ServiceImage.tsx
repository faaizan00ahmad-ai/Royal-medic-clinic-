import Image from "next/image";
import { artFor } from "@/lib/art";

/** Service photo or default illustration, via next/image (AVIF/WebP for photos). */
export function ServiceImage({
  slug,
  imageUrl,
  sizes = "(max-width: 800px) 78vw, 290px",
  priority = false,
}: {
  slug: string;
  imageUrl?: string | null;
  sizes?: string;
  priority?: boolean;
}) {
  const src = imageUrl || artFor(slug);
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={src.endsWith(".svg") || src.startsWith("https://images.pexels.com")}
      style={{ objectFit: "cover" }}
    />
  );
}
