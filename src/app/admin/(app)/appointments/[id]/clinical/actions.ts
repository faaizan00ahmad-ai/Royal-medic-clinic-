"use server";
import { runAdmin } from "../../../../_lib/action";
import { markFiledInSocrates } from "@/server/domain/clinical";

export async function markFiledAction(id: string) {
  return runAdmin("clinical.view", async ({ actor }) => {
    await markFiledInSocrates(actor, id);
    return null;
  });
}
