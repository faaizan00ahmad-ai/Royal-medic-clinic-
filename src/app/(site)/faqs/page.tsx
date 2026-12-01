import type { Metadata } from "next";
import { JsonLd } from "@/components/site/JsonLd";
import { faqJsonLd } from "@/components/site/seo";
import { getFaqs } from "@/server/domain/content";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Answers to common questions about booking, prices, medical cards, evening clinics and privacy at Royal Medics, Waterford.",
  alternates: { canonical: "/faqs" },
};

export default async function FaqsPage() {
  const faqs = await getFaqs();
  return (
    <section className="sec">
      <p className="eyebrow">Patient FAQs</p>
      <h1>Common questions</h1>
      <p className="lead">Have a question before booking? Find answers below, or call the clinic directly.</p>
      <div style={{ marginTop: 20, maxWidth: 760 }}>
        {faqs.map((f) => (
          <details key={f.id}>
            <summary>{f.question}</summary>
            <p>{f.answer}</p>
          </details>
        ))}
      </div>
      <JsonLd data={faqJsonLd(faqs.map((f) => ({ q: f.question, a: f.answer })))} />
    </section>
  );
}
