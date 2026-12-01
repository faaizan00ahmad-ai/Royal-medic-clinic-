import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { getMainLocation } from "@/server/domain/admin-catalogue";
import { getBookingSettings } from "@/server/domain/content/booking";
import { getSetting } from "@/server/infra/settings";
import { saveBookingAction, saveLocationAction, savePoliciesAction, saveSecurityAction } from "./actions";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function Settings() {
  const { user } = await requireStaff("settings.manage");
  const [loc, { booking, policies, clinical }, security, reviews, seo] = await Promise.all([
    getMainLocation(),
    getBookingSettings(),
    getSetting("security"),
    getSetting("reviews"),
    getSetting("seo"),
  ]);
  return (
    <>
      <AdminHead
        title="Settings"
        intro="Clinic details are used on the Contact page, footer, emails and Google structured data."
      />
      <div className="dash2">
        <div className="col">
          <ActionForm action={saveLocationAction} className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Clinic details</h2>
            <label className="field">
              Clinic name
              <input name="name" defaultValue={loc.name} required />
            </label>
            <label className="field">
              Address line 1
              <input name="addressLine1" defaultValue={loc.addressLine1} required />
            </label>
            <label className="field">
              Address line 2
              <input name="addressLine2" defaultValue={loc.addressLine2 ?? ""} />
            </label>
            <div className="formgrid">
              <label className="field">
                Town
                <input name="town" defaultValue={loc.town} required />
              </label>
              <label className="field">
                Eircode
                <input name="eircode" defaultValue={loc.eircode} required />
              </label>
              <label className="field">
                Phones (comma separated)
                <input name="phones" defaultValue={loc.phones.join(", ")} />
              </label>
              <label className="field">
                Email
                <input name="email" type="email" defaultValue={loc.email} required />
              </label>
            </div>
            <label className="field">
              Directions and accessibility
              <textarea name="accessibility" rows={3} defaultValue={loc.accessibility} />
            </label>
            <label className="field">
              Google Place ID (maps)
              <input name="googlePlaceId" defaultValue={loc.googlePlaceId ?? ""} />
            </label>
            <Submit>Save clinic details</Submit>
          </ActionForm>
          <ActionForm action={savePoliciesAction} className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Policies, reviews and SEO</h2>
            <p className="small mut">
              Bump a policy version when the solicitor-approved text changes; new consents record the new
              version.
            </p>
            <div className="formgrid">
              <label className="field">
                Privacy version
                <input name="privacyVersion" defaultValue={policies.privacyVersion} />
              </label>
              <label className="field">
                Terms version
                <input name="termsVersion" defaultValue={policies.termsVersion} />
              </label>
              <label className="field">
                Cancellation version
                <input name="cancellationVersion" defaultValue={policies.cancellationVersion} />
              </label>
            </div>
            <label className="field">
              Google reviews Place ID
              <input name="placeId" defaultValue={reviews.placeId} />
            </label>
            <label className="field">
              Google Business Profile URL (fallback link)
              <input name="profileUrl" defaultValue={reviews.profileUrl} />
            </label>
            <label className="field">
              Home page title
              <input name="defaultTitle" defaultValue={seo.defaultTitle} maxLength={70} />
            </label>
            <label className="field">
              Home page description
              <textarea
                name="defaultDescription"
                rows={2}
                defaultValue={seo.defaultDescription}
                maxLength={170}
              />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
        </div>
        <div className="col">
          <ActionForm
            action={saveBookingAction}
            className="card"
            success="Saved. Booking uses these rules now."
          >
            <h2 style={{ fontSize: "1.05rem" }}>Booking rules</h2>
            <div className="formgrid">
              <label className="field">
                Slot grid (minutes)
                <input
                  name="slotIntervalMin"
                  type="number"
                  min={5}
                  max={60}
                  step={5}
                  defaultValue={booking.slotIntervalMin}
                />
              </label>
              <label className="field">
                Minimum notice (minutes)
                <input name="minNoticeMin" type="number" min={0} defaultValue={booking.minNoticeMin} />
              </label>
              <label className="field">
                Book up to (days ahead)
                <input
                  name="maxDaysAhead"
                  type="number"
                  min={1}
                  max={365}
                  defaultValue={booking.maxDaysAhead}
                />
              </label>
              <label className="field">
                Hold length (minutes)
                <input name="holdMinutes" type="number" min={5} max={30} defaultValue={booking.holdMinutes} />
              </label>
              <label className="field">
                Free changes until (hours before)
                <input
                  name="cancelWindowHours"
                  type="number"
                  min={0}
                  max={168}
                  defaultValue={booking.cancelWindowHours}
                />
              </label>
              <label className="field">
                Max upcoming bookings per patient
                <input
                  name="maxActiveBookingsPerPatient"
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={booking.maxActiveBookingsPerPatient}
                />
              </label>
              <label className="field">
                Reminders (hours before, comma separated)
                <input
                  name="reminders"
                  defaultValue={booking.reminderOffsetsMin.map((m) => m / 60).join(", ")}
                />
              </label>
              <label className="field">
                Medical card holders
                <select name="medicalCardMode" defaultValue={booking.medicalCardMode}>
                  <option value="CLINIC_ONLY">Book, fee confirmed at the clinic</option>
                  <option value="FREE">Book at €0</option>
                </select>
              </label>
            </div>
            <label className="field">
              Medical card note (shown when booking)
              <textarea name="medicalCardNote" rows={2} defaultValue={booking.medicalCardNote} />
            </label>
            <label className="field">
              Cancellation summary (shown at booking)
              <textarea name="cancellationText" rows={2} defaultValue={policies.cancellationText} />
            </label>
            <Submit>Save booking rules</Submit>
          </ActionForm>
          <ActionForm action={saveSecurityAction} className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Security and clinical data</h2>
            <label className="chk">
              <input type="checkbox" name="require2fa" defaultChecked={security.require2fa} /> Require 2-step
              verification for all staff (recommended)
            </label>
            <label className="field">
              Sign out after inactivity (minutes)
              <input
                name="sessionIdleMin"
                type="number"
                min={5}
                max={240}
                defaultValue={security.sessionIdleMin}
              />
            </label>
            <label className="chk">
              <input
                type="checkbox"
                name="adminCanViewClinical"
                defaultChecked={clinical.adminCanViewClinical}
                disabled={user.role !== "OWNER"}
              />{" "}
              Admin role may view health answers (owner only)
            </label>
            <label className="chk">
              <input type="checkbox" name="uploadsEnabled" defaultChecked={clinical.uploadsEnabled} />{" "}
              Patients may upload documents
            </label>
            <label className="field">
              Max upload size (MB)
              <input name="maxUploadMB" type="number" min={1} max={10} defaultValue={clinical.maxUploadMB} />
            </label>
            <Submit>Save</Submit>
          </ActionForm>
        </div>
      </div>
    </>
  );
}
