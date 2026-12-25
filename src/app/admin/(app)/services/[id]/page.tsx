import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "../../../_lib/auth";
import { AdminHead } from "../../../_lib/ui";
import { ActionForm, Submit } from "../../../_lib/ActionForm";
import { listCategories, listDoctorsForAdmin, listServicesForAdmin } from "@/server/domain/admin-catalogue";
import { deleteServiceAction, saveServiceAction } from "../actions";

export const metadata = { title: "Edit service" };

export default async function EditService({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  const { actor } = await requireStaff("services.manage");
  const [services, categories, doctors] = await Promise.all([
    listServicesForAdmin(actor),
    listCategories(),
    listDoctorsForAdmin(actor, true),
  ]);
  const s = id === "new" ? null : services.find((x) => x.id === id);
  if (id !== "new" && !s) notFound();
  const docIds = new Set(s?.doctors.map((d) => d.doctorId) ?? doctors.map((d) => d.id));
  const check = (name: string, label: string, on: boolean, hint?: string) => (
    <label className="chk">
      <input type="checkbox" name={name} defaultChecked={on} />
      <span>
        {label}
        {hint ? <span className="hint">{hint}</span> : null}
      </span>
    </label>
  );
  return (
    <>
      <AdminHead
        title={s ? s.name : "New service"}
        intro="Content rules: no outcome claims, no specialist titles unless on the Specialist Register, no discounts that pressure patients."
      >
        <Link className="btn ghost" href="/admin/services">
          ← All services
        </Link>
        {s ? (
          <a className="btn ghost" href={`/services/${s.slug}`} target="_blank" rel="noopener noreferrer">
            View on website
          </a>
        ) : null}
      </AdminHead>
      {created ? <p className="note">Service created. It is on the website now.</p> : null}
      <ActionForm action={saveServiceAction} className="dash2">
        <input type="hidden" name="id" value={s?.id ?? ""} />
        <div className="col">
          <div className="card">
            <label className="field">
              Name
              <input name="name" defaultValue={s?.name ?? ""} required />
            </label>
            <label className="field">
              Web address (slug)
              <span className="hint">
                Leave blank to create from the name. Changing it changes the page URL.
              </span>
              <input name="slug" defaultValue={s?.slug ?? ""} />
            </label>
            <label className="field">
              Category
              <select name="categoryId" defaultValue={s?.categoryId ?? ""}>
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Short description
              <textarea
                name="shortDescription"
                rows={2}
                defaultValue={s?.shortDescription ?? ""}
                maxLength={300}
              />
            </label>
            <label className="field">
              Page content (Markdown: ### headings, **bold**, - lists)
              <textarea name="body" rows={10} defaultValue={s?.body ?? ""} />
            </label>
            <label className="field">
              Highlights (one per line)
              <textarea name="highlights" rows={3} defaultValue={s?.highlights.join("\n") ?? ""} />
            </label>
            <label className="field">
              Before-your-appointment instructions (shown on confirmation and in emails)
              <textarea name="preVisitInstructions" rows={2} defaultValue={s?.preVisitInstructions ?? ""} />
            </label>
            <label className="field">
              Eligibility note (shown when booking)
              <input name="eligibilityNote" defaultValue={s?.eligibilityNote ?? ""} />
            </label>
          </div>
        </div>
        <div className="col">
          <div className="card">
            <div className="formgrid">
              <label className="field">
                Price (€)
                <span className="hint">Leave blank for “not priced online”</span>
                <input
                  name="priceEuro"
                  inputMode="decimal"
                  defaultValue={
                    s?.priceCents != null ? (s.priceCents / 100).toFixed(2).replace(/\.00$/, "") : ""
                  }
                />
              </label>
              <label className="field">
                Price text override
                <span className="hint">e.g. “From €60”</span>
                <input name="priceText" defaultValue={s?.priceText ?? ""} />
              </label>
              <label className="field">
                Length (minutes)
                <input
                  name="durationMin"
                  type="number"
                  min={5}
                  step={5}
                  defaultValue={s?.durationMin ?? 15}
                  required
                />
              </label>
              <label className="field">
                Buffer after (minutes)
                <input
                  name="bufferAfterMin"
                  type="number"
                  min={0}
                  step={5}
                  defaultValue={s?.bufferAfterMin ?? 0}
                />
              </label>
              <label className="field">
                Payment
                <select name="paymentMode" defaultValue={s?.paymentMode ?? "BOTH"}>
                  <option value="BOTH">Online or at clinic</option>
                  <option value="ONLINE_ONLY">Online only</option>
                  <option value="CLINIC_ONLY">At clinic only</option>
                </select>
              </label>
              <label className="field">
                Order
                <input name="sort" type="number" defaultValue={s?.sort ?? 100} />
              </label>
            </div>
            {check("bookableOnline", "Bookable online", s?.bookableOnline ?? false)}
            {check(
              "active",
              "Show on website",
              s?.active ?? true,
              "Untick to hide everywhere (page returns 404)",
            )}
            {check("showOnPrices", "Show on the prices page", s?.showOnPrices ?? true)}
            {check("inPerson", "In person", s?.channels.includes("IN_PERSON") ?? true)}
            {check("phone", "By phone", s?.channels.includes("PHONE") ?? false)}
            {check(
              "requiresGeneralQuestionnaire",
              "Ask the general health questionnaire",
              s?.requiresGeneralQuestionnaire ?? true,
            )}
            <fieldset>
              <legend>Doctors who offer it</legend>
              {doctors.map((d) => (
                <label className="chk" key={d.id}>
                  <input type="checkbox" name="doctorIds" value={d.id} defaultChecked={docIds.has(d.id)} />{" "}
                  {d.name}
                </label>
              ))}
            </fieldset>
          </div>
          <div className="card">
            <label className="field">
              Image URL (optional)
              <input
                name="imageUrl"
                defaultValue={s?.imageUrl ?? ""}
                placeholder="/images/steth.jpg or https://…"
              />
            </label>
            <label className="field">
              SEO title
              <input name="seoTitle" defaultValue={s?.seoTitle ?? ""} maxLength={80} />
            </label>
            <label className="field">
              SEO description
              <textarea
                name="seoDescription"
                rows={2}
                defaultValue={s?.seoDescription ?? ""}
                maxLength={170}
              />
            </label>
          </div>
          <Submit>{s ? "Save service" : "Create service"}</Submit>
        </div>
      </ActionForm>
      {s ? (
        <ActionForm
          action={deleteServiceAction}
          confirm="Delete this service permanently?"
          success="Deleted."
          style={{ marginTop: 18 }}
        >
          <input type="hidden" name="id" value={s.id} />
          <Submit className="btn ghost sm danger">Delete service</Submit>
        </ActionForm>
      ) : null}
    </>
  );
}
