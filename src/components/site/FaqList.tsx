"use client";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";

/** FAQ accordion with a filter box (shown when the list is long). */
export function FaqList({ faqs }: { faqs: { id: string; question: string; answer: string }[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? faqs.filter((f) => `${f.question} ${f.answer}`.toLowerCase().includes(n)) : faqs;
  }, [faqs, q]);
  return (
    <div>
      {faqs.length > 8 ? (
        <label className="search" style={{ marginBottom: 14 }}>
          <span className="sr-only">Search questions</span>
          <Icon name="search" />
          <input
            type="search"
            placeholder="Search questions"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      ) : null}
      {shown.map((f) => (
        <details key={f.id}>
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
      {!shown.length ? (
        <div className="card empty">
          <b>No questions match “{q}”</b>
          <p className="mut small">Try another word, or ask us directly.</p>
        </div>
      ) : null}
    </div>
  );
}
