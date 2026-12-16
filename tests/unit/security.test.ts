import { describe, expect, it } from "vitest";
import { decrypt, decryptJson, encrypt, encryptJson } from "@/server/infra/crypto";
import {
  parseManageToken,
  signManageToken,
  signValue,
  verifyManageToken,
  verifyValue,
} from "@/server/infra/tokens";
import { canChangeOnline } from "@/server/domain/booking/manage";
import { safeFileName, sniffType } from "@/server/domain/uploads";
import { redactForLog } from "@/server/infra/logger";
import { isLockContention } from "@/server/domain/errors";
import { can, canViewClinical, ROLE_PERMISSIONS } from "@/server/domain/staff/permissions";
import type { StaffUser } from "@/server/domain/audit";

// The first configured key encrypts: "k2" from tests/setup-env.ts, or CI's own key.
const activeKeyId = process.env.DATA_ENCRYPTION_KEYS!.split(",")[0]!.split(":")[0];

describe("crypto envelope", () => {
  it("round-trips and binds to AAD", () => {
    const { data, keyId } = encrypt("secret answers", "QuestionnaireResponse:a:v");
    expect(keyId).toBe(activeKeyId);
    expect(decrypt(data, "QuestionnaireResponse:a:v").toString()).toBe("secret answers");
    expect(() => decrypt(data, "QuestionnaireResponse:b:v")).toThrow();
  });
  it("detects tampering", () => {
    const { data } = encryptJson({ a: 1 }, "x");
    const i = data.length - 20;
    data[i] = (data[i] ?? 0) ^ 0xff;
    expect(() => decryptJson(data, "x")).toThrow();
  });
  it("decrypts with an older (rotated) key", () => {
    const { data } = encrypt("old", "aad");
    const buf = Buffer.from(data);
    expect(buf.subarray(2, 2 + buf[1]!).toString()).toBe(activeKeyId);
  });
});

describe("manage tokens", () => {
  it("sign / verify / revoke by version", () => {
    const id = "cmabc1234567890xyz";
    const t = signManageToken(id, 1);
    expect(parseManageToken(t)?.appointmentId).toBe(id);
    expect(verifyManageToken(t, id, 1)).toBe(true);
    expect(verifyManageToken(t, id, 2)).toBe(false);
    expect(verifyManageToken(`${t.slice(0, -1)}A`, id, 1)).toBe(t.endsWith("A"));
    expect(parseManageToken("not-a-token")).toBeNull();
  });
  it("signed cookie values expire and resist tampering", () => {
    const v = signValue({ e: "a@b.ie" }, 60);
    expect(verifyValue<{ e: string }>(v)?.e).toBe("a@b.ie");
    expect(verifyValue(`${v}x`)).toBeNull();
    expect(verifyValue(signValue({ e: "x" }, -1))).toBeNull();
  });
});

describe("24-hour change window", () => {
  const start = new Date("2027-03-29T18:00:00Z"); // spans the 28 Mar 2027 DST change
  it("allows at 24h 00m 01s and refuses at 23h 59m 59s", () => {
    expect(canChangeOnline(start, 24, new Date(start.getTime() - (24 * 3600 + 1) * 1000))).toBe(true);
    expect(canChangeOnline(start, 24, new Date(start.getTime() - (24 * 3600 - 1) * 1000))).toBe(false);
  });
});

describe("upload checks", () => {
  it("accepts only JPEG, PNG and PDF by magic bytes", () => {
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffType(new TextEncoder().encode("GIF89a"))).toBeNull();
  });
  it("neutralises path traversal and HTML in file names", () => {
    expect(safeFileName("../../etc/passwd", "application/pdf")).toBe("passwd.pdf");
    expect(safeFileName("<script>.png", "image/jpeg")).toBe("_script_.jpg");
  });
});

describe("logging redaction", () => {
  it("never logs personal or health data", () => {
    expect(redactForLog({ email: "a@b.ie", nested: { answers: [1], appointmentId: "x" } })).toEqual({
      email: "[redacted]",
      nested: { answers: "[redacted]", appointmentId: "x" },
    });
  });
});

describe("permissions matrix", () => {
  const u = (role: StaffUser["role"], doctorId: string | null = null): StaffUser => ({
    id: "u",
    name: "n",
    email: "e",
    role,
    doctorId,
  });
  it("reception cannot see clinical data, prices or exports", () => {
    for (const p of [
      "clinical.view",
      "services.manage",
      "export.data",
      "staff.manage",
      "payments.refund",
    ] as const)
      expect(can(u("RECEPTION"), p)).toBe(false);
    expect(can(u("RECEPTION"), "payments.markPaid")).toBe(true);
  });
  it("doctor sees only own patients' clinical data; admin only when enabled", () => {
    expect(canViewClinical(u("DOCTOR", "d1"), "d1", false)).toBe(true);
    expect(canViewClinical(u("DOCTOR", "d1"), "d2", false)).toBe(false);
    expect(canViewClinical(u("ADMIN"), "d1", false)).toBe(false);
    expect(canViewClinical(u("ADMIN"), "d1", true)).toBe(true);
    expect(canViewClinical(u("RECEPTION"), "d1", true)).toBe(false);
    expect(ROLE_PERMISSIONS.OWNER.size).toBeGreaterThan(ROLE_PERMISSIONS.ADMIN.size);
  });
});

describe("isLockContention (V-9)", () => {
  it("recognises lock and serialization failures, not other errors", () => {
    expect(isLockContention({ code: "P2028" })).toBe(true);
    expect(isLockContention(new Error("canceling statement due to lock timeout"))).toBe(true);
    expect(isLockContention(Object.assign(new Error("x"), { code: "40001" }))).toBe(true);
    expect(isLockContention(new Error("boom"))).toBe(false);
    expect(isLockContention(null)).toBe(false);
  });
});
