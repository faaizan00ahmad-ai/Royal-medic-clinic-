import { ART_KEYS, artSvg } from "@/lib/art";

export const dynamic = "force-static";

export function generateStaticParams() {
  return ART_KEYS.map((k) => ({ file: `${k}.svg` }));
}

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const svg = artSvg(file.replace(/\.svg$/, ""));
  if (!svg) return new Response("Not found", { status: 404 });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
