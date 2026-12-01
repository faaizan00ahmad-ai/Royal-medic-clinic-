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
  });
}

export function Markdown({ md, className = "prose" }: { md: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />;
}
