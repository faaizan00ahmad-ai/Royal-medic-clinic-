import { beforeAll, describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { Secret, TOTP } from "otpauth";
import { db } from "@/server/infra/db";
import {
  beginEnrolment,
  confirmEnrolment,
  loadSession,
  signIn,
  verifySecondFactor,
} from "@/server/domain/staff/auth";

const PW = "correct horse battery staple";

beforeAll(async () => {
  await db.user.create({
    data: {
      email: "owner@auth.test",
      username: "admin",
      name: "Owner",
      role: "OWNER",
      passwordHash: await bcrypt.hash(PW, 4),
    },
  });
});

describe("staff sign-in", () => {
  it("works with the username", async () => {
    const r = await signIn("Admin", PW, { ipHash: "ip-a", userAgent: "test" });
    expect(r.token).toBeTruthy();
    expect((await loadSession(r.token))?.user.email).toBe("owner@auth.test");
  });
  it("still works with the email address", async () => {
    const r = await signIn("OWNER@auth.test", PW, { ipHash: "ip-b", userAgent: "test" });
    expect((await loadSession(r.token))?.user.role).toBe("OWNER");
  });
  it("rejects a wrong password with a generic error", async () => {
    await expect(
      signIn("admin", "wrong password!!", { ipHash: "ip-c", userAgent: "test" }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("TOTP 2-step: enrol with an authenticator code, then sign-in requires and accepts a code", async () => {
    const first = await signIn("owner@auth.test", PW, { ipHash: "ip-d", userAgent: "test" });
    const s = (await loadSession(first.token))!;
    const { secret } = await beginEnrolment(s.user);
    const totp = new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30 });
    const { recoveryCodes, newToken } = await confirmEnrolment(
      { type: "USER", user: s.user },
      first.token,
      secret,
      totp.generate(),
    );
    expect(recoveryCodes).toHaveLength(10);
    expect((await loadSession(newToken))?.mfaVerified).toBe(true);

    const second = await signIn("admin", PW, { ipHash: "ip-d", userAgent: "test" });
    expect(second.needs2fa).toBe(true);
    expect((await loadSession(second.token))?.needs2fa).toBe(true);
    await expect(verifySecondFactor(second.token, "000000", "ip-d")).rejects.toMatchObject({
      code: "CODE_INVALID",
    });
    const rotated = await verifySecondFactor(second.token, totp.generate(), "ip-d");
    expect((await loadSession(rotated))?.needs2fa).toBe(false);
    expect(await loadSession(second.token)).toBeNull(); // old session id revoked on rotation
    // recovery code works once
    const third = await signIn("owner@auth.test", PW, { ipHash: "ip-e", userAgent: "test" });
    await verifySecondFactor(third.token, recoveryCodes[0]!, "ip-e");
    const fourth = await signIn("admin", PW, { ipHash: "ip-f", userAgent: "test" });
    await expect(verifySecondFactor(fourth.token, recoveryCodes[0]!, "ip-f")).rejects.toMatchObject({
      code: "CODE_INVALID",
    });
  });
});
