import { renderMarkdownWithToc } from "@/components/site/Markdown";
import { getContent } from "@/server/domain/content";
import { getSetting } from "@/server/infra/settings";
import { fmtDateStr } from "@/lib/time";
import type { ContentKey } from "@/lib/content";

const VERSION_KEY = {
  "legal.privacy": "privacyVersion",
  "legal.terms": "termsVersion",
  "legal.cancellation": "cancellationVersion",
} as const;

/** Policy page rendered from an admin-editable content block, with contents and a last-updated date. */
export async function LegalPage({ k, title }: { k: Extract<ContentKey, `legal.${string}`>; title: string }) {
  const [c, policies] = await Promise.all([getContent(k), getSetting("policies")]);
  const { html, toc } = renderMarkdownWithToc(c.markdown);
  const vk = VERSION_KEY[k as keyof typeof VERSION_KEY];
  const date = vk ? /\d{4}-\d{2}-\d{2}/.exec(policies[vk])?.[0] : undefined;
  return (
    <section className="sec">
      <p className="eyebrow">Legal</p>
      <h1>{title}</h1>
      {date ? (
        <p className="small mut">
          Last updated {fmtDateStr(date, { day: "numeric", month: "long", year: "numeric" })}
        </p>
      ) : null}
      <div className="legal">
        {toc.length > 2 ? (
          <nav className="card legaltoc" aria-label="On this page">
            <b>On this page</b>
            <ol>
              {toc.map((t) => (
                <li key={t.id}>
                  <a href={`#${t.id}`}>{t.text}</a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        <div className="card legalbody">
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </section>
  );
}
