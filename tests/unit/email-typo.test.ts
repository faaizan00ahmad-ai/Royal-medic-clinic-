import { describe, expect, it } from "vitest";
import { suggestEmail } from "@/lib/email-typo";

describe("suggestEmail", () => {
  it("suggests the provider for a slip in its name", () => {
    expect(suggestEmail("aoife@gmial.com")).toBe("aoife@gmail.com");
    expect(suggestEmail("aoife@hotmial.com")).toBe("aoife@hotmail.com");
    expect(suggestEmail("Aoife@Gmail.con")).toBe("aoife@gmail.com");
    expect(suggestEmail("sean@outlok.ie")).toBe("sean@outlook.ie");
  });
  it("fixes a mistyped ending on any domain", () => {
    expect(suggestEmail("info@clinic.con")).toBe("info@clinic.com");
    expect(suggestEmail("info@school.nett")).toBe("info@school.net");
  });
  it("leaves correct and unknown addresses alone", () => {
    expect(suggestEmail("aoife@gmail.com")).toBeNull();
    expect(suggestEmail("info@royalclinicmedics.ie")).toBeNull();
    expect(suggestEmail("me@tcd.ie")).toBeNull();
    expect(suggestEmail("not-an-email")).toBeNull();
    expect(suggestEmail("half@")).toBeNull();
  });
});
