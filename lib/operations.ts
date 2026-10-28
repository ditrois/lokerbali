import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { deleteAsset, type MediaStorage } from "./assets";
import { enqueueEmail } from "./email/outbox";
import { audit, ownedJob, publishJob } from "./marketplace";
import { DomainError, logEvent, requireActor, transaction } from "./security";
import { imagePlatforms, type SocialProvider } from "./social/zernio";

export async function updateSettings(
  prisma: PrismaClient,
  adminId: string,
  input: unknown,
) {
  const data = z
    .object({
      checkoutEnabled: z.boolean(),
      manualPaymentInstructions: z.string().trim().max(3000),
      refundPolicy: z.string().trim().max(10_000).default(""),
      contactEmail: z.union([z.literal(""), z.email()]),
      requireCompanyVerification: z.boolean(),
      requireSalary: z.boolean(),
      defaultApplicationMethod: z.enum([
        "INTERNAL",
        "WHATSAPP",
        "EMAIL",
        "EXTERNAL",
      ]),
    })
    .parse(input);
  if (data.checkoutEnabled && !data.refundPolicy)
    throw new DomainError(
      "Lengkapi ketentuan pengembalian dana sebelum membuka checkout.",
    );
  if (
    data.checkoutEnabled &&
    (!data.contactEmail ||
      (!data.manualPaymentInstructions && !process.env.MIDTRANS_SERVER_KEY))
  )
    throw new DomainError(
      "Lengkapi kontak dan metode pembayaran sebelum membuka checkout.",
    );
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    await tx.siteSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...data },
      update: data,
    });
    await audit(
      tx,
      adminId,
      "SITE_SETTINGS_UPDATED",
      "SiteSettings",
      "default",
    );
  });
}

export async function updateCatalogue(
  prisma: PrismaClient,
  adminId: string,
  type: "region" | "category",
  input: { id?: string; name: string; slug: string; active: boolean },
) {
  const data = z
    .object({
      id: z.string().optional(),
      name: z.string().trim().min(2).max(100),
      slug: z.string().regex(/^[a-z0-9-]{2,100}$/),
      active: z.boolean(),
    })
    .parse(input);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    if (type === "region") {
      const before = data.id
        ? await tx.baliRegion.findUniqueOrThrow({ where: { id: data.id } })
        : null;
      const region = before
        ? await tx.baliRegion.update({
            where: { id: before.id },
            data: { name: data.name, slug: data.slug },
          })
        : await tx.baliRegion.create({
            data: { name: data.name, slug: data.slug },
          });
      if (before && before.name !== data.name)
        await tx.job.updateMany({
          where: { region: before.name },
          data: { region: data.name },
        });
      await audit(tx, adminId, "REGION_SAVED", "BaliRegion", region.id);
    } else {
      const before = data.id
        ? await tx.jobCategory.findUniqueOrThrow({ where: { id: data.id } })
        : null;
      const category = before
        ? await tx.jobCategory.update({
            where: { id: before.id },
            data: { name: data.name, slug: data.slug, active: data.active },
          })
        : await tx.jobCategory.create({
            data: { name: data.name, slug: data.slug, active: data.active },
          });
      if (before && before.name !== data.name)
        await tx.job.updateMany({
          where: { category: before.name },
          data: { category: data.name },
        });
      await audit(tx, adminId, "CATEGORY_SAVED", "JobCategory", category.id);
    }
  });
}

export async function saveSocialChannel(
  prisma: PrismaClient,
  adminId: string,
  input: unknown,
  provider: SocialProvider,
) {
  const data = z
    .object({
      id: z.string().optional(),
      key: z.string().regex(/^[a-z][a-z0-9_-]{0,49}$/),
      name: z.string().trim().min(2).max(100),
      accountId: z.string().min(1).max(150),
      platform: z.enum(imagePlatforms),
      active: z.boolean(),
    })
    .parse(input);
  await requireActor(prisma, adminId, "ADMIN");
  const accounts = await provider.accounts();
  if (
    !accounts.some(
      (account) =>
        account.id === data.accountId && account.platform === data.platform,
    )
  )
    throw new DomainError(
      "Akun dan platform belum terhubung pada akun Zernio ini.",
    );
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const { id, ...fields } = data;
    const channel = id
      ? await tx.socialChannel.update({
          where: { id },
          data: { ...fields, verifiedAt: new Date() },
        })
      : await tx.socialChannel.create({
          data: { ...fields, verifiedAt: new Date() },
        });
    await audit(
      tx,
      adminId,
      "SOCIAL_CHANNEL_VERIFIED",
      "SocialChannel",
      channel.id,
    );
  });
}

export async function expireAndRemind(
  prisma: PrismaClient,
  now = new Date(),
  limit = 100,
) {
  let expired = 0;
  let reminders = 0;
  const jobs = await prisma.job.findMany({
    where: {
      status: {
        in: ["PUBLISHED", "SCHEDULED", "UNDER_REVIEW", "REVISION_REQUIRED"],
      },
      expiresAt: { lte: new Date(now.getTime() + 3 * 86_400_000) },
      OR: [
        { expiresAt: { lte: now } },
        { status: "PUBLISHED", expiryReminderSentAt: null },
      ],
    },
    orderBy: { expiresAt: "asc" },
    take: limit,
  });
  for (const job of jobs)
    await transaction(prisma, async (tx) => {
      const current = await tx.job.findUniqueOrThrow({
        where: { id: job.id },
        include: { employer: { include: { user: true } } },
      });
      if (!current.expiresAt || current.status === "EXPIRED") return;
      const user = current.employer.user;
      if (current.expiresAt <= now) {
        await tx.job.update({
          where: { id: current.id },
          data: { status: "EXPIRED", approvedRevision: null },
        });
        await enqueueEmail(
          tx,
          user.email,
          `job:${current.id}:expired:${current.expiresAt.toISOString()}`,
          { type: "job_expired", name: user.name, jobTitle: current.title },
        );
        await audit(tx, null, "JOB_EXPIRED", "Job", current.id);
        expired++;
      } else if (current.status === "PUBLISHED") {
        const key = `job:${current.id}:expiring:${current.expiresAt.toISOString()}`;
        const exists = await tx.emailDelivery.findUnique({
          where: { idempotencyKey: key },
        });
        if (!exists) {
          await enqueueEmail(tx, user.email, key, {
            type: "job_expiring",
            name: user.name,
            jobTitle: current.title,
            expiresAt: current.expiresAt.toLocaleString("id-ID", {
              timeZone: "Asia/Makassar",
            }),
          });
          reminders++;
        }
        await tx.job.update({
          where: { id: current.id },
          data: { expiryReminderSentAt: now },
        });
      }
    });
  const orders = await prisma.order.findMany({
    where: {
      status: "PENDING",
      gatewayOrderId: null,
      invoiceExpiresAt: { lte: now },
      payments: { none: { status: "PENDING" } },
    },
    take: limit,
  });
  for (const order of orders)
    await prisma.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
  logEvent("maintenance.expiry", { expired, reminders });
  return { expired, reminders };
}

export async function cleanupTemporaryAssets(
  prisma: PrismaClient,
  now = new Date(),
  storage?: MediaStorage,
) {
  const assets = await prisma.storedAsset.findMany({
    where: {
      temporary: true,
      createdAt: { lt: new Date(now.getTime() - 60 * 60_000) },
    },
    take: 100,
  });
  let deleted = 0;
  for (const asset of assets) {
    try {
      await deleteAsset(prisma, asset, storage);
      deleted++;
    } catch {
      logEvent("asset.cleanup.retry", { assetId: asset.id });
    }
  }
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  await prisma.accountToken.deleteMany({
    where: { expiresAt: { lt: new Date(now.getTime() - 86_400_000) } },
  });
  // Keep a redacted tombstone so an old business event can never be sent twice.
  const emailCutoff = new Date(now.getTime() - 30 * 86_400_000);
  await prisma.emailDelivery.updateMany({
    where: { createdAt: { lt: emailCutoff }, status: "SENT" },
    data: { recipient: "redacted@deleted.invalid", payloadEncrypted: null },
  });
  await prisma.emailDelivery.updateMany({
    where: { createdAt: { lt: emailCutoff }, status: { not: "SENT" } },
    data: {
      recipient: "redacted@deleted.invalid",
      payloadEncrypted: null,
      status: "FAILED",
      terminalAt: now,
      lastError: "DELIVERY_RETENTION_EXPIRED",
    },
  });
  await prisma.funnelMetric.deleteMany({
    where: { day: { lt: new Date(now.getTime() - 90 * 86_400_000) } },
  });
  return { deleted };
}

export async function applyRetention(prisma: PrismaClient, now = new Date()) {
  const cutoff = (days: number) => new Date(now.getTime() - days * 86_400_000);
  let processed = 0;
  const applications = await prisma.jobApplication.findMany({
    where: {
      updatedAt: { lt: cutoff(730) },
      anonymizedAt: null,
      retentionHold: false,
    },
    take: 100,
  });
  for (const item of applications)
    await transaction(prisma, async (tx) => {
      const changed = await tx.jobApplication.updateMany({
        where: {
          id: item.id,
          anonymizedAt: null,
          retentionHold: false,
          updatedAt: { lt: cutoff(730) },
        },
        data: {
          name: null,
          email: null,
          phone: null,
          coverLetter: null,
          resumeAssetId: null,
          anonymizedAt: now,
        },
      });
      if (!changed.count) return;
      if (item.resumeAssetId)
        await tx.storedAsset.updateMany({
          where: { id: item.resumeAssetId },
          data: { temporary: true },
        });
      await tx.auditLog.create({
        data: {
          action: "DATA_RETENTION_APPLIED",
          entityType: "APPLICATION",
          entityId: item.id,
          idempotencyKey: `retention:application:${item.id}`,
        },
      });
      processed++;
    });
  const payments = await prisma.payment.findMany({
    where: {
      createdAt: { lt: cutoff(1825) },
      evidencePurgedAt: null,
      retentionHold: false,
    },
    take: 100,
  });
  for (const item of payments)
    await transaction(prisma, async (tx) => {
      const changed = await tx.payment.updateMany({
        where: { id: item.id, evidencePurgedAt: null, retentionHold: false },
        data: {
          evidenceAssetId: null,
          evidenceUrl: null,
          evidencePurgedAt: now,
        },
      });
      if (!changed.count) return;
      if (item.evidenceAssetId)
        await tx.storedAsset.updateMany({
          where: { id: item.evidenceAssetId },
          data: { temporary: true },
        });
      await tx.auditLog.create({
        data: {
          action: "DATA_RETENTION_APPLIED",
          entityType: "PAYMENT_EVIDENCE",
          entityId: item.id,
          idempotencyKey: `retention:payment:${item.id}`,
        },
      });
      processed++;
    });
  const users = await prisma.user.findMany({
    where: {
      closedAt: { lt: cutoff(30) },
      anonymizedAt: null,
      retentionHold: false,
    },
    take: 100,
  });
  for (const item of users)
    await transaction(prisma, async (tx) => {
      const changed = await tx.user.updateMany({
        where: { id: item.id, anonymizedAt: null, retentionHold: false },
        data: {
          name: "Akun ditutup",
          email: `closed-${item.id}@deleted.invalid`,
          passwordHash: null,
          emailVerifiedAt: null,
          anonymizedAt: now,
          sessionVersion: { increment: 1 },
        },
      });
      if (!changed.count) return;
      const profile = await tx.employerProfile.findUnique({
        where: { userId: item.id },
      });
      if (profile) {
        await tx.employerProfile.update({
          where: { id: profile.id },
          data: {
            companyName: "Perusahaan ditutup",
            legalName: null,
            phone: null,
            website: null,
            logoUrl: null,
          },
        });
        await tx.company.updateMany({
          where: { employerId: profile.id },
          data: {
            name: "Perusahaan ditutup",
            legalName: null,
            email: null,
            phone: null,
            website: null,
            description: "",
            address: "",
            logoAssetId: null,
            active: false,
          },
        });
      }
      await tx.accountToken.deleteMany({ where: { userId: item.id } });
      await tx.storedAsset.updateMany({
        where: { ownerId: item.id, purpose: "LOGO" },
        data: { temporary: true },
      });
      await tx.auditLog.create({
        data: {
          action: "DATA_RETENTION_APPLIED",
          entityType: "CLOSED_ACCOUNT",
          entityId: item.id,
          idempotencyKey: `retention:user:${item.id}`,
        },
      });
      processed++;
    });
  const consents = await prisma.consentRecord.findMany({
    where: { createdAt: { lt: cutoff(1825) }, anonymizedAt: null },
    take: 100,
  });
  for (const item of consents)
    await transaction(prisma, async (tx) => {
      const changed = await tx.consentRecord.updateMany({
        where: { id: item.id, anonymizedAt: null },
        data: { subjectHash: null, applicationId: null, anonymizedAt: now },
      });
      if (!changed.count) return;
      await tx.auditLog.create({
        data: {
          action: "DATA_RETENTION_APPLIED",
          entityType: "CONSENT_RECORD",
          entityId: item.id,
          idempotencyKey: `retention:consent:${item.id}`,
        },
      });
      processed++;
    });
  const logs = await prisma.auditLog.findMany({
    where: { createdAt: { lt: cutoff(1825) }, retentionProcessedAt: null },
    take: 100,
  });
  for (const item of logs)
    await transaction(prisma, async (tx) => {
      const changed = await tx.auditLog.updateMany({
        where: { id: item.id, retentionProcessedAt: null },
        data: {
          actorId: null,
          metadata: Prisma.JsonNull,
          retentionProcessedAt: now,
        },
      });
      if (!changed.count) return;
      await tx.auditLog.create({
        data: {
          action: "DATA_RETENTION_APPLIED",
          entityType: "AUDIT_LOG",
          entityId: item.id,
          idempotencyKey: `retention:audit:${item.id}`,
        },
      });
      processed++;
    });
  return { processed };
}

export async function schedulePublication(
  prisma: PrismaClient,
  adminId: string,
  jobId: string,
  at: Date,
) {
  if (
    !Number.isFinite(at.getTime()) ||
    at <= new Date() ||
    at.getTime() > Date.now() + 365 * 86_400_000
  )
    throw new DomainError(
      "Pilih waktu publikasi mendatang, maksimal satu tahun.",
    );
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, adminId, jobId, true);
    if (
      job.status !== "SCHEDULED" ||
      job.approvedRevision !== job.revision ||
      job.order?.status !== "PAID"
    )
      throw new DomainError("Lowongan belum siap dijadwalkan.");
    if (job.expiresAt && at >= job.expiresAt)
      throw new DomainError("Jadwal harus sebelum akhir masa tayang.");
    await tx.job.update({
      where: { id: jobId },
      data: { scheduledFor: at, scheduleError: null },
    });
    await audit(tx, adminId, "PUBLICATION_SCHEDULED", "Job", jobId, {
      scheduledFor: at.toISOString(),
    });
  });
}
export async function publishScheduled(prisma: PrismaClient, now = new Date()) {
  const jobs = await prisma.job.findMany({
    where: { status: "SCHEDULED", scheduledFor: { lte: now } },
    include: {
      moderationReviews: {
        where: { decision: "APPROVE" },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    take: 100,
  });
  let published = 0;
  for (const job of jobs) {
    try {
      const approver = job.moderationReviews[0]?.actorId;
      if (!approver) throw new Error("No approver");
      await publishJob(prisma, approver, job.id, now);
      published++;
    } catch {
      await prisma.job.updateMany({
        where: { id: job.id, status: "SCHEDULED" },
        data: { scheduleError: "PUBLICATION_REQUIRES_REVIEW" },
      });
    }
  }
  return { published };
}

export async function setRetentionHold(
  prisma: PrismaClient,
  adminId: string,
  entity: "APPLICATION" | "PAYMENT" | "USER",
  id: string,
  hold: boolean,
  reason: "LEGAL_DISPUTE" | "SECURITY_INVESTIGATION" | "RESOLVED",
) {
  if (hold === (reason === "RESOLVED"))
    throw new DomainError(
      "Pilih alasan yang sesuai untuk penahanan atau pelepasan.",
    );
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const changed =
      entity === "APPLICATION"
        ? await tx.jobApplication.updateMany({
            where: { id, anonymizedAt: null },
            data: { retentionHold: hold },
          })
        : entity === "PAYMENT"
          ? await tx.payment.updateMany({
              where: { id, evidencePurgedAt: null },
              data: { retentionHold: hold },
            })
          : await tx.user.updateMany({
              where: { id, anonymizedAt: null },
              data: { retentionHold: hold },
            });
    if (!changed.count)
      throw new DomainError("Data tidak ditemukan atau sudah dianonimkan.");
    await audit(
      tx,
      adminId,
      hold ? "RETENTION_HOLD_SET" : "RETENTION_HOLD_RELEASED",
      entity,
      id,
      { reason },
    );
  });
}
