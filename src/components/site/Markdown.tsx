import "server-only";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

/** Render admin-edited Markdown safely (sanitised allow-list; links get rel=noopener). */
export function renderMarkdown(md: string): string {
  const raw = marked.parse(md, { async: false, gfm: true, breaks: false });
  // Keep the outline valid under the page's h1 (WCAG 1.3.1 heading order): if the content's
  // top heading level is h3 or lower, shift every heading up so it starts at h2.
  const levels = [...raw.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  const shift = levels.length ? Math.max(0, Math.min(...levels) - 2) : 0;
  const html = shift
    ? raw.replace(
        /<(\/?)h([1-6])\b/g,
        (_, slash: string, n: string) => `<${slash}h${Math.max(2, Number(n) - shift)}`,
      )
    : raw;
  // Wide tables scroll inside their own box (CSS); tabindex lets keyboard users scroll them (WCAG 2.1.1).
  return sanitizeHtml(html, {
    allowedTags: [
      "h2",
      "h3",
      "h4",
      "p",
      "ul",
      "ol",
      "li",
      "strong",
      "em",
      "a",
      "br",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "blockquote",
      "code",
      "hr",
    ],
    allowedAttributes: { a: ["href", "title", "rel", "target"] },
    allowedSchemes: ["https", "mailto", "tel"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? "";
        const external = /^https?:\/\//.test(href);
        return {
          tagName,
          attribs: external ? { ...attribs, rel: "noopener noreferrer", target: "_blank" } : attribs,
        };
      },
      h1: "h2",
    },
  }).replace(/<table>/g, '<table tabindex="0">');
}

export function Markdown({ md, className = "prose" }: { md: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />;
}

/** Markdown plus a table of contents: every h2 gets a stable id (added after sanitising). */
export function renderMarkdownWithToc(md: string): { html: string; toc: { id: string; text: string }[] } {
  const toc: { id: string; text: string }[] = [];
  const seen = new Set<string>();
  const html = renderMarkdown(md).replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner: string) => {
    const text = inner
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .trim();
    let id =
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "section";
    while (seen.has(id)) id += "-x";
    seen.add(id);
    toc.push({ id, text });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html, toc };
}
