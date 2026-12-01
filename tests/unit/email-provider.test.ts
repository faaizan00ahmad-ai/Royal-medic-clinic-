import { describe, expect, it } from "vitest";
import {
  describeSmtpError,
  devEmailShortcutsEnabled,
  selectEmailProvider,
} from "@/server/infra/email/provider";

describe("email provider selection", () => {
  it("prefers Resend, then SMTP, then console", () => {
    expect(selectEmailProvider({ RESEND_API_KEY: "re_x", SMTP_HOST: "smtp.gmail.com" })).toBe("resend");
    expect(selectEmailProvider({ SMTP_HOST: "smtp.gmail.com" })).toBe("smtp");
    expect(selectEmailProvider({})).toBe("console");
  });
});

describe("dev-only on-screen shortcuts (OTP code, links)", () => {
  it("are enabled only for the console provider outside production", () => {
    expect(devEmailShortcutsEnabled({ NODE_ENV: "development" })).toBe(true);
  });
  it("are NEVER enabled in production", () => {
    expect(devEmailShortcutsEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(devEmailShortcutsEnabled({ NODE_ENV: "development", VERCEL_ENV: "production" })).toBe(false);
  });
  it("are NEVER enabled when a real email is sent (Resend or SMTP)", () => {
    expect(devEmailShortcutsEnabled({ NODE_ENV: "development", RESEND_API_KEY: "re_x" })).toBe(false);
    expect(devEmailShortcutsEnabled({ NODE_ENV: "development", SMTP_HOST: "smtp.gmail.com" })).toBe(false);
  });
});

describe("SMTP errors", () => {
  it("explain auth failures without exposing credentials", () => {
    const m = describeSmtpError({
      code: "EAUTH",
      responseCode: 535,
      message: "535 bad creds for clinic@gmail.com pass=secret",
    });
    expect(m).toMatch(/App Password/);
    expect(m).not.toMatch(/secret|clinic@gmail/);
    expect(describeSmtpError({ message: "failure for clinic@gmail.com" })).not.toMatch(/clinic@gmail/);
  });
});
