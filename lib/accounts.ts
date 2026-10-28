import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  appUrl,
  DomainError,
  emailSchema,
  hashPassword,
  newToken,
  passwordSchema,
  rateLimit,
  tokenHash,
  transaction,
  verifyPassword,
} from "./security";
import { enqueueEmail } from "./email/outbox";
import { LEGAL_VERSION } from "./legal";

export async function registerAccount(prisma: PrismaClient, input: unknown) {
  const values = z
    .object({
      name: z.string().trim().min(2).max(100),
      email: emailSchema,
      password: passwordSchema,
      consent: z.literal(true),
    })
    .parse(input);
  await rateLimit(prisma, "registration", values.email, 3, 60 * 60_000);
  const passwordHash = await hashPassword(values.password);
  const token = newToken();
  await transaction(prisma, async (tx) => {
    const exists = await tx.user.findUnique({ where: { email: values.email } });
    if (exists) return; // Same public response: do not disclose registered addresses.
    const user = await tx.user.create({
      data: { email: values.email, name: values.name, passwordHash },
    });
    await tx.accountToken.create({
      data: {
        tokenHash: tokenHash(token),
        userId: user.id,
        purpose: "VERIFY",
        expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      },
    });
    await enqueueEmail(
      tx,
      user.email,
      `verify:${user.id}:${tokenHash(token)}`,
      {
        type: "email_verification",
        name: user.name,
        verificationUrl: appUrl(`/akun/verifikasi?token=${token}`),
      },
    );
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "ACCOUNT_REGISTERED",
        entityType: "User",
        entityId: user.id,
        metadata: { consent: true, legalVersion: LEGAL_VERSION },
      },
    });
  });
}

export async function authenticateAccount(
  prisma: PrismaClient,
  input: unknown,
) {
  const values = z
    .object({ email: emailSchema, password: z.string().min(1).max(128) })
    .safeParse(input);
  if (!values.success) return null;
  await rateLimit(prisma, "login", values.data.email, 10, 15 * 60_000);
  const user = await prisma.user.findUnique({
    where: { email: values.data.email },
  });
  const valid = await verifyPassword(
    values.data.password,
    user?.passwordHash ?? `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`,
  );
  if (
    !user ||
    !valid ||
    !user.emailVerifiedAt ||
    user.suspendedAt ||
    user.closedAt
  )
    return null;
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: "LOGIN_SUCCEEDED",
      entityType: "User",
      entityId: user.id,
    },
  });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    sessionVersion: user.sessionVersion,
  };
}

export async function requestAccountToken(
  prisma: PrismaClient,
  input: unknown,
  purpose: "VERIFY" | "RESET",
) {
  const email = emailSchema.parse(input);
  await rateLimit(prisma, `account-token:${purpose}`, email, 3, 60 * 60_000);
  const token = newToken();
  await transaction(prisma, async (tx) => {
    const user = await tx.user.findUnique({ where: { email } });
    if (
      !user ||
      user.closedAt ||
      user.suspendedAt ||
      (purpose === "VERIFY" && user.emailVerifiedAt)
    )
      return;
    await tx.accountToken.updateMany({
      where: { userId: user.id, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await tx.accountToken.create({
      data: {
        tokenHash: tokenHash(token),
        userId: user.id,
        purpose,
        expiresAt: new Date(
          Date.now() + (purpose === "VERIFY" ? 24 * 60 : 30) * 60_000,
        ),
      },
    });
    await enqueueEmail(
      tx,
      user.email,
      `${purpose.toLowerCase()}:${user.id}:${tokenHash(token)}`,
      purpose === "VERIFY"
        ? {
            type: "email_verification",
            name: user.name || "Rekan",
            verificationUrl: appUrl(`/akun/verifikasi?token=${token}`),
          }
        : {
            type: "password_reset",
            name: user.name || "Rekan",
            resetUrl: appUrl(`/akun/reset?token=${token}`),
          },
    );
  });
}

export async function consumeAccountToken(
  prisma: PrismaClient,
  token: string,
  purpose: "VERIFY" | "RESET",
  password?: string,
) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new DomainError("Tautan tidak valid atau sudah kedaluwarsa.");
  const passwordHash =
    purpose === "RESET"
      ? await hashPassword(passwordSchema.parse(password))
      : undefined;
  await transaction(prisma, async (tx) => {
    const now = new Date();
    const record = await tx.accountToken.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { user: true },
    });
    if (
      !record ||
      record.purpose !== purpose ||
      record.consumedAt ||
      record.expiresAt <= now ||
      record.user.suspendedAt ||
      record.user.closedAt
    )
      throw new DomainError("Tautan tidak valid atau sudah kedaluwarsa.");
    const consumed = await tx.accountToken.updateMany({
      where: {
        tokenHash: record.tokenHash,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) throw new DomainError("Tautan sudah digunakan.");
    await tx.user.update({
      where: { id: record.userId },
      data:
        purpose === "VERIFY"
          ? { emailVerifiedAt: now }
          : {
              passwordHash,
              emailVerifiedAt: record.user.emailVerifiedAt ?? now,
              sessionVersion: { increment: 1 },
            },
    });
    if (purpose === "RESET")
      await tx.accountToken.updateMany({
        where: { userId: record.userId, purpose: "RESET", consumedAt: null },
        data: { consumedAt: now },
      });
    await tx.auditLog.create({
      data: {
        actorId: record.userId,
        action: purpose === "VERIFY" ? "EMAIL_VERIFIED" : "PASSWORD_RESET",
        entityType: "User",
        entityId: record.userId,
      },
    });
  });
}
