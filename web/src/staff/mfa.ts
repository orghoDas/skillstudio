import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createOTP } from "@better-auth/utils/otp";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database } from "@/db/client";
import { sessions, staffAuthenticators } from "@/db/schema";
import { consumeRateLimit } from "@/security/rate-limit";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const period = 30;

function key() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is required for staff access.");
  return `staff-authenticator:${secret}`;
}

/** 160 random bits in the Base32 form authenticator apps accept for typing. */
function newSecret() {
  return Array.from(randomBytes(32), (byte) => alphabet[byte % 32]).join("");
}

export function secretBytes(base32: string) {
  const bits = Array.from(base32, (character) => alphabet.indexOf(character).toString(2).padStart(5, "0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => parseInt(byte, 2));
}

export const codeAt = (base32: string, step: number) => createOTP(secretBytes(base32)).hotp(step);

const hash = (code: string) => createHash("sha256").update(code).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Returns the time step a code matches, allowing one step of clock drift, if it's newer than the last used. */
async function matchStep(base32: string, code: string, lastStep: number) {
  const now = Math.floor(Date.now() / 1000 / period);
  for (const step of [now, now - 1, now + 1]) {
    if (step > lastStep && same(await codeAt(base32, step), code)) return step;
  }
  return null;
}

/** The setup details while an authenticator is unconfirmed, or null once it's in use. */
export async function pendingAuthenticator(userId: string, email: string) {
  const db = database();
  await db.insert(staffAuthenticators)
    .values({ userId, encryptedSecret: await symmetricEncrypt({ key: key(), data: newSecret() }) }).onConflictDoNothing();
  const [row] = await db.select().from(staffAuthenticators).where(and(eq(staffAuthenticators.userId, userId), isNull(staffAuthenticators.confirmedAt)));
  if (!row) return null;
  const secret = await symmetricDecrypt({ key: key(), data: row.encryptedSecret });
  const label = encodeURIComponent(`SkillStudio:${email}`);
  return { secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=SkillStudio` };
}

type Result = { ok: false; reason: "limited" | "wrong" } | { ok: true; recoveryCodes?: string[] };

/** Checks an authenticator or recovery code and marks this session as verified. */
export async function verifyStaffCode(userId: string, sessionId: string, input: string): Promise<Result> {
  if (!await consumeRateLimit(`mfa:${userId}`, 5, 5 * 60_000)) return { ok: false, reason: "limited" };
  const code = input.replace(/[\s-]/g, "").toUpperCase();

  return database().transaction(async (tx): Promise<Result> => {
    // The lock makes each code and recovery code usable once.
    const [row] = await tx.select().from(staffAuthenticators).where(eq(staffAuthenticators.userId, userId)).for("update");
    if (!row) return { ok: false, reason: "wrong" };

    let recoveryCodes: string[] | undefined;
    if (/^\d{6}$/.test(code)) {
      const step = await matchStep(await symmetricDecrypt({ key: key(), data: row.encryptedSecret }), code, row.lastStep);
      if (step === null) return { ok: false, reason: "wrong" };
      if (!row.confirmedAt) {
        recoveryCodes = Array.from({ length: 8 }, () => newSecret().slice(0, 16));
        await recordAudit(tx, { actorId: userId, action: "staff.authenticator_added", targetType: "person", targetId: userId });
      }
      await tx.update(staffAuthenticators).set({
        lastStep: step,
        ...(recoveryCodes && { confirmedAt: new Date(), recoveryHashes: recoveryCodes.map(hash) }),
      }).where(eq(staffAuthenticators.userId, userId));
    } else {
      const used = hash(code);
      if (!row.confirmedAt || !row.recoveryHashes.includes(used)) return { ok: false, reason: "wrong" };
      const remaining = row.recoveryHashes.filter((value) => value !== used);
      await tx.update(staffAuthenticators).set({ recoveryHashes: remaining }).where(eq(staffAuthenticators.userId, userId));
      await recordAudit(tx, {
        actorId: userId, action: "staff.recovery_code_used", targetType: "person", targetId: userId, detail: { remaining: remaining.length },
      });
    }
    await tx.update(sessions).set({ mfaVerifiedAt: new Date() }).where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
    return { ok: true, recoveryCodes: recoveryCodes?.map((value) => value.match(/.{4}/g)!.join("-")) };
  });
}

export async function hasAuthenticator(userId: string) {
  const [row] = await database().select({ userId: staffAuthenticators.userId }).from(staffAuthenticators)
    .where(and(eq(staffAuthenticators.userId, userId), isNotNull(staffAuthenticators.confirmedAt)));
  return Boolean(row);
}
