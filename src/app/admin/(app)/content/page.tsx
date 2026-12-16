import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listFaqsAdmin } from "@/server/domain/admin-catalogue";
import { getContent } from "@/server/domain/content";
import { deleteFaqAction, saveBlockAction, saveFaqAction } from "./actions";
import type { ContentKey } from "@/lib/content";

export const metadata = { title: "Website content" };
export const dynamic = "force-dynamic";

const MD: [ContentKey, string][] = [
  ["about.story", "About page: our story"],
  ["booking.emergencyNotice", "Booking: emergency notice"],
  ["booking.questionnaireIntro", "Booking: health questions intro"],
  ["legal.privacy", "Privacy notice"],
  ["legal.terms", "Terms"],
  ["legal.cookies", "Cookie policy"],
  ["legal.cancellation", "Cancellation policy"],
  ["legal.accessibility", "Accessibility"],
];

export default async function Content() {
  const { actor } = await requireStaff("content.manage");
  const [banner, hero, why, quals, members, contact, soon, faqs] = await Promise.all([
    getContent("banner"),
    getContent("home.hero"),
    getContent("home.why"),
    getContent("about.quals"),
    getContent("about.memberships"),
    getContent("contact.intro"),
    getContent("doctors.soon"),
    listFaqsAdmin(actor),
  ]);
  const md = await Promise.all(
    MD.map(async ([k, label]) => ({
      k,
      label,
      value: ((await getContent(k)) as { markdown: string }).markdown,
    })),
  );
  return (
    <>
      <AdminHead
        title="Website content"
        intro="Edit every page of the website here. Nothing needs a developer. Changes are live within seconds."
      />
      <p className="row small viewlinks">
        <b>View on the website:</b>
        {(
          [
            ["/", "Home"],
            ["/about", "About"],
            ["/contact", "Contact"],
            ["/faqs", "FAQs"],
            ["/privacy", "Privacy"],
            ["/terms", "Terms"],
            ["/cookies", "Cookies"],
            ["/cancellation-policy", "Cancellation"],
            ["/accessibility", "Accessibility"],
          ] as const
        ).map(([href, l]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">
            {l} ↗
          </a>
        ))}
      </p>
      <div className="dash2">
        <div className="col">
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="banner" />
            <h2 style={{ fontSize: "1.05rem" }}>Announcement banner</h2>
            <label className="chk">
              <input type="checkbox" name="on" defaultChecked={banner.on} /> Show the banner
            </label>
            <label className="field">
              Text
              <input
                name="text"
                defaultValue={banner.text}
                maxLength={200}
                placeholder="e.g. Closed on Monday 7 December"
              />
            </label>
            <Submit>Save banner</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="home.hero" />
            <h2 style={{ fontSize: "1.05rem" }}>Home page</h2>
            <label className="field">
              Headline
              <input name="title" defaultValue={hero.title} maxLength={120} />
            </label>
            <label className="field">
              Intro
              <textarea name="intro" rows={2} defaultValue={hero.intro} maxLength={400} />
            </label>
            <label className="field">
              Hero image URL (optional)
              <input name="imageUrl" defaultValue={hero.imageUrl ?? ""} />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="home.why" />
            <h2 style={{ fontSize: "1.05rem" }}>Home: why patients choose us</h2>
            <label className="field">
              One per line: Title | short text
              <textarea
                name="lines"
                rows={4}
                defaultValue={why.map((w) => `${w.title} | ${w.text}`).join("\n")}
              />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="about.quals" />
            <h2 style={{ fontSize: "1.05rem" }}>About: qualifications</h2>
            <label className="field">
              One per line: ABBR | Title | detail
              <textarea
                name="lines"
                rows={4}
                defaultValue={quals.map((q) => `${q.abbr} | ${q.title} | ${q.detail}`).join("\n")}
              />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="about.memberships" />
            <h2 style={{ fontSize: "1.05rem" }}>About: memberships</h2>
            <label className="field">
              One per line: ABBR | Title | detail
              <textarea
                name="lines"
                rows={4}
                defaultValue={members.map((q) => `${q.abbr} | ${q.title} | ${q.detail}`).join("\n")}
              />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="contact.intro" />
            <h2 style={{ fontSize: "1.05rem" }}>Contact page intro</h2>
            <label className="field">
              <span className="sr-only">Text</span>
              <textarea name="text" rows={2} defaultValue={contact.text} />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
          <ActionForm action={saveBlockAction} className="card">
            <input type="hidden" name="key" value="doctors.soon" />
            <label className="chk">
              <input type="checkbox" name="show" defaultChecked={soon.show} /> Show “More doctors joining
              soon” on the About page
            </label>
            <Submit className="btn ghost sm">Save</Submit>
          </ActionForm>
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem" }}>FAQs</h2>
            {faqs.map((q) => (
              <details key={q.id} style={{ boxShadow: "none", background: "#f7f8fb" }}>
                <summary>
                  {q.question} {!q.active ? <span className="pill grey">hidden</span> : null}
                </summary>
                <ActionForm action={saveFaqAction}>
                  <input type="hidden" name="id" value={q.id} />
                  <label className="field">
                    Question
                    <input name="question" defaultValue={q.question} />
                  </label>
                  <label className="field">
                    Answer
                    <textarea name="answer" rows={3} defaultValue={q.answer} />
                  </label>
                  <div className="row2">
                    <label className="field">
                      Order
                      <input name="sort" type="number" defaultValue={q.sort} />
                    </label>
                    <label className="chk">
                      <input type="checkbox" name="active" defaultChecked={q.active} /> Show
                    </label>
                  </div>
                  <Submit className="btn sm">Save FAQ</Submit>
                </ActionForm>
                <ActionForm
                  action={deleteFaqAction}
                  confirm="Delete this FAQ?"
                  style={{ margin: "8px 0 14px" }}
                >
                  <input type="hidden" name="id" value={q.id} />
                  <Submit className="btn ghost sm danger">Delete</Submit>
                </ActionForm>
              </details>
            ))}
            <h3 style={{ margin: "14px 0 6px" }}>Add a FAQ</h3>
            <ActionForm action={saveFaqAction} resetOnSuccess success="Added. It is on the website now.">
              <label className="field">
                Question
                <input name="question" required />
              </label>
              <label className="field">
                Answer
                <textarea name="answer" rows={3} required />
              </label>
              <input type="hidden" name="active" value="on" />
              <Submit className="btn sm">Add FAQ</Submit>
            </ActionForm>
          </div>
          {md.map((b) => (
            <ActionForm key={b.k} action={saveBlockAction} className="card">
              <input type="hidden" name="key" value={b.k} />
              <h2 style={{ fontSize: "1.05rem" }}>{b.label}</h2>
              <label className="field">
                <span className="sr-only">Markdown</span>
                <textarea name="markdown" rows={b.k.startsWith("legal") ? 12 : 5} defaultValue={b.value} />
              </label>
              <Submit className="btn sm">Save</Submit>
            </ActionForm>
          ))}
        </div>
      </div>
    </>
  );
}
