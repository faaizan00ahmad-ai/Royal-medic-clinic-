import type { Metadata } from "next";
import { JsonLd } from "@/components/site/JsonLd";
import { faqJsonLd } from "@/components/site/seo";
import Link from "next/link";
import { FaqList } from "@/components/site/FaqList";
import { Icon } from "@/components/ui/Icon";
import { getFaqs, getLocation } from "@/server/domain/content";
import { telHref } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Answers to common questions about booking, prices, medical cards, evening clinics and privacy at Royal Medics, Waterford.",
  alternates: { canonical: "/faqs" },
};

export default async function FaqsPage() {
  const [faqs, location] = await Promise.all([getFaqs(), getLocation()]);
  const phone = location.phones[0] ?? "";
  return (
    <section className="sec">
      <p className="eyebrow">Patient FAQs</p>
      <h1>Common questions</h1>
      <p className="lead">Have a question before booking? Find answers below, or call the clinic directly.</p>
      <div className="faqlayout">
        <FaqList faqs={faqs} />
        <aside className="card faqside" aria-label="Still have a question?">
          <h2>Still have a question?</h2>
          <p className="mut small">We are happy to help before you book.</p>
          {phone ? (
            <a className="btn" href={telHref(phone)}>
              <Icon name="phone" /> Call {phone}
            </a>
          ) : null}
          <Link className="btn ghost" href="/contact">
            <Icon name="mail" /> Send a message
          </Link>
          <Link className="btn ghost" href="/book">
            <Icon name="cal" /> Book online
          </Link>
          <p className="small mut" style={{ margin: "6px 0 0" }}>
            Medical emergency? Call 112 or 999.
          </p>
        </aside>
      </div>
      <JsonLd data={faqJsonLd(faqs.map((f) => ({ q: f.question, a: f.answer })))} />
    </section>
  );
}
