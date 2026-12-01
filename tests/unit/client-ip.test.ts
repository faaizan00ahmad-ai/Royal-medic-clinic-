import { describe, expect, it } from "vitest";
import { pickClientIp } from "@/server/infra/request";

const h = (m: Record<string, string>) => (n: string) => m[n] ?? null;

describe("client IP for rate limits (V-1)", () => {
  it("on Vercel uses only the platform header, ignoring spoofed X-Real-IP", () => {
    expect(
      pickClientIp(h({ "x-real-ip": "6.6.6.6", "x-vercel-forwarded-for": "1.2.3.4" }), {
        VERCEL: "1",
        NODE_ENV: "production",
      }),
    ).toBe("1.2.3.4");
  });
  it("in production without a trusted proxy, spoofed headers are ignored", () => {
    expect(
      pickClientIp(h({ "x-real-ip": "6.6.6.6", "x-forwarded-for": "7.7.7.7" }), { NODE_ENV: "production" }),
    ).toBe("untrusted-proxy");
  });
  it("honours proxy headers only when TRUST_PROXY_HEADERS=true", () => {
    expect(
      pickClientIp(h({ "x-real-ip": "5.5.5.5" }), { NODE_ENV: "production", TRUST_PROXY_HEADERS: "true" }),
    ).toBe("5.5.5.5");
  });
});
