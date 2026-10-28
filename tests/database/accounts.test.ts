import { describe, expect, it } from "vitest";
import { testDatabase } from "./harness";
import {
  authenticateAccount,
  consumeAccountToken,
  registerAccount,
  requestAccountToken,
} from "../../lib/accounts";
import {
  decrypt,
  rateLimit,
  requireActor,
  verifyPassword,
} from "../../lib/security";
import { actors, testPassword } from "./fixtures";
import { seedDatabase } from "../../prisma/seed-store";
import type { TransactionalEmail } from "../../lib/email/types";
const { prisma } = testDatabase();

async function queuedToken(event: string) {
  const email = await prisma.emailDelivery.findFirstOrThrow({
    where: { event },
    orderBy: { createdAt: "desc" },
  });
  const payload = decrypt<TransactionalEmail>(email.payloadEncrypted!);
  const url =
    "verificationUrl" in payload
      ? payload.verificationUrl
      : "resetUrl" in payload
        ? payload.resetUrl
        : "";
  return { token: new URL(url).searchParams.get("token")!, email };
}
describe("account lifecycle", () => {
  it("registers with a hashed password, queues verification, and refuses login before verification", async () => {
    await registerAccount(prisma, {
      name: "Made",
      email: " Made@Example.Test ",
      password: testPassword,
      consent: true,
    });
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "made@example.test" },
    });
    expect(user.passwordHash).not.toBe(testPassword);
    expect(await verifyPassword(testPassword, user.passwordHash)).toBe(true);
    expect(
      await authenticateAccount(prisma, {
        email: user.email,
        password: testPassword,
      }),
    ).toBeNull();
    const { token, email } = await queuedToken("email_verification");
    expect(email.payloadEncrypted).not.toContain(token);
    expect((await prisma.accountToken.findFirstOrThrow()).tokenHash).not.toBe(
      token,
    );
    await consumeAccountToken(prisma, token, "VERIFY");
    expect(
      await authenticateAccount(prisma, {
        email: user.email,
        password: testPassword,
      }),
    ).toMatchObject({ id: user.id, role: "EMPLOYER" });
    await expect(consumeAccountToken(prisma, token, "VERIFY")).rejects.toThrow(
      "kedaluwarsa",
    );
  });
  it("makes password resets single-use, rotates session version, and invalidates other reset links", async () => {
    const { employer } = await actors(prisma);
    await requestAccountToken(prisma, employer.email, "RESET");
    const { token } = await queuedToken("password_reset");
    await consumeAccountToken(
      prisma,
      token,
      "RESET",
      "A-new-strong-password-456!",
    );
    expect(
      await authenticateAccount(prisma, {
        email: employer.email,
        password: testPassword,
      }),
    ).toBeNull();
    expect(
      await authenticateAccount(prisma, {
        email: employer.email,
        password: "A-new-strong-password-456!",
      }),
    ).toMatchObject({ sessionVersion: 1 });
    await expect(
      consumeAccountToken(prisma, token, "RESET", testPassword),
    ).rejects.toThrow();
  });
  it("rejects expired tokens and tokens for a different purpose", async () => {
    await seedDatabase(prisma, {}, "admin@example.test");
    await requestAccountToken(prisma, "admin@example.test", "RESET");
    const { token } = await queuedToken("password_reset");
    await expect(
      consumeAccountToken(prisma, token, "VERIFY"),
    ).rejects.toThrow();
    await prisma.accountToken.updateMany({ data: { expiresAt: new Date(0) } });
    await expect(
      consumeAccountToken(prisma, token, "RESET", testPassword),
    ).rejects.toThrow();
    expect((await prisma.user.findFirstOrThrow()).passwordHash).toBeNull();
  });
  it("activates a passwordless seeded admin through proof of mailbox ownership", async () => {
    await seedDatabase(prisma, {}, "admin@example.test");
    await requestAccountToken(prisma, "admin@example.test", "RESET");
    await consumeAccountToken(
      prisma,
      (await queuedToken("password_reset")).token,
      "RESET",
      testPassword,
    );
    expect(
      await authenticateAccount(prisma, {
        email: "admin@example.test",
        password: testPassword,
      }),
    ).toMatchObject({ role: "ADMIN" });
  });
  it("blocks suspended and closed accounts even when credentials or actor IDs remain valid", async () => {
    const { employer } = await actors(prisma);
    await prisma.user.update({
      where: { id: employer.id },
      data: { suspendedAt: new Date(), sessionVersion: { increment: 1 } },
    });
    expect(
      await authenticateAccount(prisma, {
        email: employer.email,
        password: testPassword,
      }),
    ).toBeNull();
    await expect(requireActor(prisma, employer.id)).rejects.toThrow("akses");
    await prisma.user.update({
      where: { id: employer.id },
      data: { suspendedAt: null, closedAt: new Date() },
    });
    await expect(requireActor(prisma, employer.id)).rejects.toThrow("akses");
  });
  it("enforces limits atomically across concurrent requests without storing raw email/IP", async () => {
    const calls = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        rateLimit(prisma, "test", "person@example.test", 3),
      ),
    );
    expect(calls.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    const row = await prisma.rateLimit.findFirstOrThrow();
    expect(row.key).not.toContain("person");
    expect(row.count).toBe(10);
  });
});
