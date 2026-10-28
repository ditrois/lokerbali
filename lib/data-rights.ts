import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { enqueueEmail } from "./email/outbox";
import {
  appUrl,
  decrypt,
  DomainError,
  emailSchema,
  encrypt,
  newToken,
  pseudonym,
  rateLimit,
  tokenHash,
  transaction,
} from "./security";
import { audit } from "./marketplace";

export async function requestDataRights(prisma: PrismaClient, input: unknown) {
  const value = z
    .object({ email: emailSchema, kind: z.enum(["EXPORT", "DELETE"]) })
    .parse(input);
  await rateLimit(prisma, "data-rights", value.email, 3, 60 * 60_000);
  await transaction(prisma, async (tx) => {
    const user = await tx.user.findUnique({
      where: { email: value.email },
      select: { id: true },
    });
    const application = await tx.jobApplication.findFirst({
      where: { email: value.email, anonymizedAt: null },
      select: { id: true },
    });
    if (!user && !application) return;
    const token = newToken();
    const request = await tx.dataRequest.create({
      data: {
        kind: value.kind,
        userId: user?.id,
        subjectHash: pseudonym(value.email),
        emailEncrypted: encrypt(value.email),
        tokenHash: tokenHash(token),
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    await enqueueEmail(tx, value.email, `data-rights:${request.id}`, {
      type: "data_rights",
      name: "Rekan LokerBali",
      confirmationUrl: appUrl(`/hak-data/konfirmasi?token=${token}`),
    });
  });
}

export async function confirmDataRights(
  prisma: PrismaClient,
  token: string,
  expectedKind: "EXPORT" | "DELETE",
) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new DomainError("Tautan tidak valid atau kedaluwarsa.");
  return transaction(prisma, async (tx) => {
    const request = await tx.dataRequest.findUnique({
      where: { tokenHash: tokenHash(token) },
    });
    if (
      !request ||
      request.kind !== expectedKind ||
      request.status !== "PENDING" ||
      !request.emailEncrypted ||
      !request.expiresAt ||
      request.expiresAt <= new Date()
    )
      throw new DomainError(
        "Tautan tidak valid, sudah digunakan, atau kedaluwarsa.",
      );
    const email = decrypt<string>(request.emailEncrypted);
    const user = request.userId
      ? await tx.user.findUnique({
          where: { id: request.userId },
          include: {
            employerProfile: {
              include: {
                company: true,
                jobs: {
                  select: {
                    id: true,
                    title: true,
                    status: true,
                    createdAt: true,
                  },
                },
                orders: {
                  include: {
                    payments: {
                      select: {
                        id: true,
                        status: true,
                        provider: true,
                        createdAt: true,
                      },
                    },
                  },
                },
              },
            },
          },
        })
      : null;
    if (request.kind === "DELETE" && user?.role === "ADMIN") {
      if (
        (await tx.user.count({
          where: { role: "ADMIN", suspendedAt: null, closedAt: null },
        })) <= 1
      )
        throw new DomainError(
          "Tunjuk admin pengganti sebelum menutup akun admin terakhir.",
        );
    }
    const applications = await tx.jobApplication.findMany({
      where: { email, anonymizedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        coverLetter: true,
        createdAt: true,
        consentAt: true,
        privacyVersion: true,
        resumeAssetId: true,
        retentionHold: true,
        job: { select: { title: true } },
      },
      take: 2000,
    });
    if (applications.length >= 2000)
      throw new DomainError(
        "Permintaan ini memerlukan bantuan tim untuk diproses lengkap.",
      );
    if (request.kind === "DELETE") {
      if (user?.retentionHold || applications.some((a) => a.retentionHold))
        throw new DomainError(
          "Sebagian data sedang dalam penahanan hukum. Hubungi tim untuk peninjauan permintaan.",
        );
      for (const application of applications) {
        await tx.jobApplication.update({
          where: { id: application.id },
          data: {
            name: null,
            email: null,
            phone: null,
            coverLetter: null,
            resumeAssetId: null,
            anonymizedAt: new Date(),
          },
        });
        if (application.resumeAssetId)
          await tx.storedAsset.updateMany({
            where: { id: application.resumeAssetId },
            data: { temporary: true },
          });
        await tx.consentRecord.updateMany({
          where: { applicationId: application.id },
          data: {
            subjectHash: null,
            applicationId: null,
            anonymizedAt: new Date(),
          },
        });
      }
      if (user) {
        await tx.user.update({
          where: { id: user.id },
          data: { closedAt: new Date(), sessionVersion: { increment: 1 } },
        });
        await tx.accountToken.deleteMany({ where: { userId: user.id } });
      }
    }
    await tx.dataRequest.update({
      where: { id: request.id },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        tokenHash: null,
        emailEncrypted: null,
        subjectHash: null,
      },
    });
    await audit(
      tx,
      user?.id ?? null,
      `DATA_${request.kind}_COMPLETED`,
      "DataRequest",
      request.id,
    );
    return request.kind === "EXPORT"
      ? {
          exportedAt: new Date().toISOString(),
          account: user
            ? {
                name: user.name,
                email: user.email,
                createdAt: user.createdAt,
                company: user.employerProfile?.company,
                jobs: user.employerProfile?.jobs,
                orders: user.employerProfile?.orders.map((order) => ({
                  id: order.id,
                  jobId: order.jobId,
                  price: order.priceSnapshot,
                  durationDays: order.durationDaysSnapshot,
                  status: order.status,
                  createdAt: order.createdAt,
                  payments: order.payments,
                })),
              }
            : null,
          applications: applications.map(
            ({ resumeAssetId: _, retentionHold: __, ...a }) => {
              void _;
              void __;
              return a;
            },
          ),
        }
      : null;
  });
}
