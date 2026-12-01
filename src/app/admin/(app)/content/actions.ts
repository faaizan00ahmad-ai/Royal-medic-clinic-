"use server";
import { revalidatePath } from "next/cache";
import { runAdmin, str, bool } from "../../_lib/action";
import { deleteFaq, FaqSchema, saveContentBlock, saveFaq } from "@/server/domain/admin-catalogue";
import { CONTENT_SCHEMAS, type ContentKey } from "@/lib/content";
import { DomainError } from "@/server/domain/errors";

const MARKDOWN_KEYS = [
  "about.story",
  "booking.emergencyNotice",
  "booking.questionnaireIntro",
  "legal.privacy",
  "legal.terms",
  "legal.cookies",
  "legal.cancellation",
  "legal.accessibility",
] as const;

export async function saveBlockAction(_p: unknown, f: FormData) {
  return runAdmin("content.manage", async ({ actor }) => {
    const key = str(f, "key") as ContentKey;
    if (!(key in CONTENT_SCHEMAS)) throw new DomainError("VALIDATION", "Unknown content");
    let value: unknown;
    if ((MARKDOWN_KEYS as readonly string[]).includes(key)) value = { markdown: str(f, "markdown") };
    else if (key === "banner") value = { on: bool(f, "on"), text: str(f, "text") };
    else if (key === "home.hero")
      value = {
        title: str(f, "title"),
        intro: str(f, "intro"),
        ...(str(f, "imageUrl") ? { imageUrl: str(f, "imageUrl") } : {}),
      };
    else if (key === "contact.intro") value = { text: str(f, "text") };
    else if (key === "doctors.soon") value = { show: bool(f, "show") };
    else if (key === "home.why" || key === "about.quals" || key === "about.memberships") {
      // One item per line: "Title | text" (why) or "ABBR | Title | detail" (quals/memberships)
      const lines = str(f, "lines")
        .split("\n")
        .map((l) => l.split("|").map((x) => x.trim()))
        .filter((p) => p[0]);
      value =
        key === "home.why"
          ? lines.map(([title = "", text = ""]) => ({ title, text }))
          : lines.map(([abbr = "", title = "", detail = ""]) => ({ abbr, title, detail }));
    }
    await saveContentBlock(actor, key, value);
    revalidatePath("/admin/content");
    return null;
  });
}

export async function saveFaqAction(_p: unknown, f: FormData) {
  return runAdmin("content.manage", async ({ actor }) => {
    await saveFaq(
      actor,
      str(f, "id") || null,
      FaqSchema.parse({
        question: str(f, "question"),
        answer: str(f, "answer"),
        sort: str(f, "sort") || "100",
        active: bool(f, "active"),
      }),
    );
    revalidatePath("/admin/content");
    return null;
  });
}

export async function deleteFaqAction(_p: unknown, f: FormData) {
  return runAdmin("content.manage", async ({ actor }) => {
    await deleteFaq(actor, str(f, "id"));
    revalidatePath("/admin/content");
    return "Deleted. Removed from the website.";
  });
}
