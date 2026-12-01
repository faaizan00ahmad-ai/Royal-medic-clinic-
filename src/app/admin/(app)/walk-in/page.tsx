import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listServicesForAdmin, listDoctorsForAdmin } from "@/server/domain/admin-catalogue";
import { localParts } from "@/lib/time";
import { WalkInForm } from "./WalkInForm";

export const metadata = { title: "Walk-in and phone booking" };

export default async function WalkIn() {
  const { actor, user } = await requireStaff("appointments.manage");
  const [services, doctors] = await Promise.all([
    listServicesForAdmin(actor, true),
    listDoctorsForAdmin(actor, true),
  ]);
  const now = localParts(new Date());
  const rounded = Math.ceil(now.minutes / 15) * 15;
  return (
    <>
      <AdminHead
        title="Walk-in and phone booking"
        intro="Uses the same rules as online booking, so a time can never be booked twice."
      />
      <WalkInForm
        services={services
          .filter((s) => s.active)
          .map((s) => ({
            id: s.id,
            name: s.name,
            durationMin: s.durationMin,
            doctorIds: s.doctors.map((d) => d.doctorId),
          }))}
        doctors={doctors
          .filter((d) => user.role !== "DOCTOR" || d.id === user.doctorId)
          .map((d) => ({ id: d.id, name: d.name }))}
        today={now.date}
        nowTime={`${String(Math.floor(rounded / 60) % 24).padStart(2, "0")}:${String(rounded % 60).padStart(2, "0")}`}
      />
    </>
  );
}
