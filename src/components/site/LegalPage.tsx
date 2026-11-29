import { Markdown } from "@/components/site/Markdown";
import { getContent } from "@/server/domain/content";
import type { ContentKey } from "@/lib/content";

/** Policy page rendered from an admin-editable content block. */
export async function LegalPage({ k, title }: { k: Extract<ContentKey, `legal.${string}`>; title: string }) {
  const c = await getContent(k);
  return (
    <section className="sec">
      <p className="eyebrow">Legal</p>
      <h1>{title}</h1>
      <div className="card wrapmid" style={{ marginTop: 16 }}>
        <Markdown md={c.markdown} />
      </div>
    </section>
  );
}
