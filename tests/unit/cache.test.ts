import { describe, expect, it } from "vitest";
import { invalidate, takeFailedRevalidations } from "@/server/infra/cache";

describe("revalidation failures are surfaced (D-30)", () => {
  it("records tags that could not be revalidated so the admin can be told", () => {
    const env = process.env as Record<string, string | undefined>;
    const prev = env.NODE_ENV;
    env.NODE_ENV = "development";
    try {
      // Outside a Next request revalidateTag throws, which simulates a failed revalidation.
      expect(invalidate(["services", "prices"])).toBe(false);
      expect(takeFailedRevalidations().sort()).toEqual(["prices", "services"]);
      expect(takeFailedRevalidations()).toEqual([]);
    } finally {
      env.NODE_ENV = prev;
    }
  });
});
