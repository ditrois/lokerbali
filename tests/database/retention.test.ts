import { describe, expect, it } from "vitest";
import { testDatabase } from "./harness";
import { actors, candidateValues } from "./fixtures";
import { requestDataRights, confirmDataRights } from "../../lib/data-rights";
import { applyRetention } from "../../lib/operations";
import { decrypt } from "../../lib/security";
import { submitApplication } from "../../lib/marketplace";
import type { TransactionalEmail } from "../../lib/email/types";
const { prisma } = testDatabase();
async function applied() {
  const a = await actors(prisma);
  await prisma.job.update({
    where: { id: a.job.id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
    },
  });
  const applicationId = await submitApplication(
    prisma,
    a.job.id,
    candidateValues,
  );
  return { ...a, applicationId };
}
async function rightsToken() {
  const email = await prisma.emailDelivery.findFirstOrThrow({
    where: { event: "data_rights" },
    orderBy: { createdAt: "desc" },
  });
  const payload = decrypt<TransactionalEmail>(email.payloadEncrypted!);
  if (payload.type !== "data_rights") throw new Error("Wrong template");
  return new URL(payload.confirmationUrl).searchParams.get("token")!;
}
describe("data rights and retention", () => {
  it("exports only the confirmed mailbox's applications and consumes its token once", async () => {
    await applied();
    await requestDataRights(prisma, {
      email: candidateValues.email,
      kind: "EXPORT",
    });
    const token = await rightsToken();
    const result = await confirmDataRights(prisma, token, "EXPORT");
    expect(result?.applications).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("passwordHash");
    expect(JSON.stringify(result)).not.toContain("payloadEncrypted");
    expect(
      (await prisma.dataRequest.findFirstOrThrow()).emailEncrypted,
    ).toBeNull();
    await expect(confirmDataRights(prisma, token, "EXPORT")).rejects.toThrow();
  });
  it("never performs deletion through an export endpoint or an export through a deletion action", async () => {
    await applied();
    await requestDataRights(prisma, {
      email: candidateValues.email,
      kind: "DELETE",
    });
    const token = await rightsToken();
    await expect(confirmDataRights(prisma, token, "EXPORT")).rejects.toThrow();
    expect((await prisma.jobApplication.findFirstOrThrow()).name).toBe(
      candidateValues.name,
    );
    await confirmDataRights(prisma, token, "DELETE");
    expect(await prisma.jobApplication.findFirst()).toMatchObject({
      name: null,
      email: null,
      phone: null,
      coverLetter: null,
    });
    expect(
      (await prisma.consentRecord.findFirstOrThrow()).subjectHash,
    ).toBeNull();
  });
  it("respects legal holds and leaves a deletion token available for review instead of losing it", async () => {
    const a = await applied();
    await prisma.jobApplication.update({
      where: { id: a.applicationId },
      data: { retentionHold: true },
    });
    await requestDataRights(prisma, {
      email: candidateValues.email,
      kind: "DELETE",
    });
    await expect(
      confirmDataRights(prisma, await rightsToken(), "DELETE"),
    ).rejects.toThrow("penahanan hukum");
    expect((await prisma.dataRequest.findFirstOrThrow()).status).toBe(
      "PENDING",
    );
  });
  it("anonymizes old applications exactly once, marks attachments for deletion, and writes one audit", async () => {
    const a = await applied();
    const now = new Date();
    const asset = await prisma.storedAsset.create({
      data: {
        purpose: "RESUME",
        jobId: a.job.id,
        temporary: false,
        mimeType: "application/pdf",
        size: 12,
      },
    });
    await prisma.jobApplication.update({
      where: { id: a.applicationId },
      data: {
        updatedAt: new Date(now.getTime() - 731 * 86_400_000),
        resumeAssetId: asset.id,
      },
    });
    await applyRetention(prisma, now);
    await applyRetention(prisma, now);
    expect(
      (await prisma.jobApplication.findFirstOrThrow()).anonymizedAt,
    ).not.toBeNull();
    expect((await prisma.storedAsset.findFirstOrThrow()).temporary).toBe(true);
    expect(
      await prisma.auditLog.count({
        where: { entityType: "APPLICATION", action: "DATA_RETENTION_APPLIED" },
      }),
    ).toBe(1);
  });
  it("holds back retained data, but removes credentials from closed accounts after the grace period", async () => {
    const a = await applied();
    const now = new Date();
    await prisma.jobApplication.update({
      where: { id: a.applicationId },
      data: { updatedAt: new Date(0), retentionHold: true },
    });
    await prisma.user.update({
      where: { id: a.employer.id },
      data: { closedAt: new Date(now.getTime() - 31 * 86_400_000) },
    });
    await applyRetention(prisma, now);
    expect((await prisma.jobApplication.findFirstOrThrow()).name).toBe(
      candidateValues.name,
    );
    expect(
      await prisma.user.findUnique({ where: { id: a.employer.id } }),
    ).toMatchObject({
      passwordHash: null,
      emailVerifiedAt: null,
      name: "Akun ditutup",
    });
    expect((await prisma.company.findFirstOrThrow()).active).toBe(false);
  });
});
