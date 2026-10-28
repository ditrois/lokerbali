import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { enqueueEmail } from "./email/outbox";
import { recordMetric } from "./metrics";
import {
  appUrl,
  DomainError,
  pseudonym,
  rateLimit,
  requireActor,
  slugify,
  transaction,
  tokenHash,
} from "./security";
import {
  candidateInput,
  companyInput,
  jobInput,
  planInput,
} from "./validation";
import { LEGAL_VERSION } from "./legal";

type Tx = Prisma.TransactionClient;
const settingsDefault = {
  checkoutEnabled: false,
  manualPaymentInstructions: "",
  refundPolicy: "",
  contactEmail: "",
  requireCompanyVerification: true,
  requireSalary: false,
  defaultApplicationMethod: "INTERNAL",
};
export async function siteSettings(tx: Tx | PrismaClient) {
  return (
    (await tx.siteSettings.findUnique({ where: { id: "default" } })) ??
    settingsDefault
  );
}
export async function audit(
  tx: Tx,
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Prisma.InputJsonValue,
) {
  await tx.auditLog.create({
    data: { actorId, action, entityType, entityId, metadata },
  });
}
const jobRelations = {
  employer: { include: { user: true, company: true } },
  order: { include: { payments: true } },
} satisfies Prisma.JobInclude;

export async function ownedJob(
  tx: Tx,
  actorId: string,
  id: string,
  admin = false,
) {
  const actor = await requireActor(tx, actorId, admin ? "ADMIN" : "EMPLOYER");
  const job = await tx.job.findUnique({ where: { id }, include: jobRelations });
  if (!job || (!admin && job.employer.userId !== actor.id))
    throw new DomainError("Lowongan tidak ditemukan.", "NOT_FOUND");
  return job;
}

export async function saveCompany(
  prisma: PrismaClient,
  actorId: string,
  input: unknown,
) {
  const values = companyInput.parse(input);
  await rateLimit(prisma, "company", actorId, 20);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, actorId, "EMPLOYER");
    const profile = await tx.employerProfile.upsert({
      where: { userId: actorId },
      create: { userId: actorId, companyName: values.name },
      update: { companyName: values.name, verifiedAt: null },
    });
    if (values.logoAssetId) {
      const logo = await tx.storedAsset.findFirst({
        where: { id: values.logoAssetId, ownerId: actorId, purpose: "LOGO" },
      });
      if (!logo) throw new DomainError("Logo tidak valid.");
      await tx.storedAsset.update({
        where: { id: logo.id },
        data: { temporary: false },
      });
    }
    const data = {
      ...values,
      legalName: values.legalName || null,
      email: values.email || null,
      verifiedAt: null,
    };
    const previous = await tx.company.findUnique({
      where: { employerId: profile.id },
      select: { logoAssetId: true },
    });
    const company = await tx.company.upsert({
      where: { employerId: profile.id },
      create: {
        employerId: profile.id,
        slug: `${slugify(values.name)}-${randomUUID().slice(0, 8)}`,
        ...data,
      },
      update: data,
    });
    if (
      previous?.logoAssetId &&
      values.logoAssetId &&
      previous.logoAssetId !== values.logoAssetId
    )
      await tx.storedAsset.updateMany({
        where: { id: previous.logoAssetId },
        data: { temporary: true },
      });
    // Critical company changes invalidate live visibility until an administrator verifies them.
    await tx.job.updateMany({
      where: {
        employerId: profile.id,
        status: { in: ["PUBLISHED", "SCHEDULED"] },
      },
      data: { status: "UNDER_REVIEW", approvedRevision: null },
    });
    await audit(tx, actorId, "COMPANY_SAVED", "Company", company.id);
    return company;
  });
}

export async function saveJob(
  prisma: PrismaClient,
  actorId: string,
  input: unknown,
  id?: string,
  revision?: number,
) {
  const { noCandidateFees: _, ...values } = jobInput.parse(input);
  void _;
  await rateLimit(prisma, "job-save", actorId, 30);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, actorId, "EMPLOYER");
    const profile = await tx.employerProfile.findUnique({
      where: { userId: actorId },
      include: { company: true },
    });
    if (!profile?.company?.active)
      throw new DomainError("Lengkapi profil perusahaan terlebih dahulu.");
    if (
      !(await tx.baliRegion.findUnique({ where: { name: values.region } })) ||
      !(await tx.jobCategory.findFirst({
        where: { name: values.category, active: true },
      }))
    )
      throw new DomainError("Wilayah atau kategori tidak valid.");
    const settings = await siteSettings(tx);
    if (
      settings.requireSalary &&
      (values.salaryMin === null || values.salaryMax === null)
    )
      throw new DomainError("Kisaran gaji wajib diisi.");
    let job;
    if (id) {
      const previous = await ownedJob(tx, actorId, id);
      if (previous.revision !== revision)
        throw new DomainError(
          "Lowongan berubah. Muat ulang halaman sebelum menyimpan.",
          "CONFLICT",
        );
      if (
        ["EXPIRED", "REJECTED"].includes(previous.status) ||
        previous.takenDownAt
      )
        throw new DomainError("Lowongan ini tidak dapat diedit.");
      const status =
        previous.status === "DRAFT"
          ? "DRAFT"
          : previous.status === "AWAITING_PAYMENT"
            ? "AWAITING_PAYMENT"
            : "REVISION_REQUIRED";
      job = await tx.job.update({
        where: { id },
        data: {
          ...values,
          status,
          approvedRevision: null,
          scheduledFor: null,
          scheduleError: null,
          revision: { increment: 1 },
        },
      });
    } else {
      job = await tx.job.create({
        data: {
          ...values,
          employerId: profile.id,
          slug: `${slugify(values.title)}-${randomUUID().slice(0, 8)}`,
        },
      });
    }
    await audit(tx, actorId, id ? "JOB_UPDATED" : "JOB_CREATED", "Job", job.id);
    return job;
  });
}

export async function checkout(
  prisma: PrismaClient,
  actorId: string,
  jobId: string,
  planId: string,
  refundPolicySeenHash: string,
) {
  await rateLimit(prisma, "checkout", actorId, 10);
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, actorId, jobId);
    if (job.order) return job.order;
    if (job.status !== "DRAFT")
      throw new DomainError("Lowongan tidak dapat dibayar pada status ini.");
    const settings = await siteSettings(tx);
    if (
      !settings.checkoutEnabled ||
      !settings.refundPolicy.trim() ||
      (!settings.manualPaymentInstructions && !process.env.MIDTRANS_SERVER_KEY)
    )
      throw new DomainError("Pembayaran belum dibuka. Hubungi tim LokerBali.");
    const refundPolicy = settings.refundPolicy.trim();
    if (refundPolicySeenHash !== tokenHash(refundPolicy))
      throw new DomainError(
        "Ketentuan pengembalian dana berubah. Muat ulang halaman sebelum melanjutkan.",
      );
    if (
      settings.requireCompanyVerification &&
      !job.employer.company?.verifiedAt
    )
      throw new DomainError("Perusahaan harus diverifikasi sebelum checkout.");
    const plan = await tx.postingPlan.findFirst({
      where: { id: planId, active: true },
    });
    if (!plan) throw new DomainError("Paket tidak tersedia.");
    const order = await tx.order.create({
      data: {
        employerId: job.employerId,
        jobId,
        planId,
        priceSnapshot: plan.price,
        planNameSnapshot: plan.name,
        benefitsSnapshot: plan.benefits,
        refundPolicySnapshot: refundPolicy,
        durationDaysSnapshot: plan.durationDays,
        featuredSnapshot: plan.featured,
        urgentSnapshot: plan.urgent,
        invoiceExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      },
    });
    await tx.job.update({
      where: { id: job.id },
      data: { status: "AWAITING_PAYMENT" },
    });
    await recordMetric(tx, "checkout");
    await audit(tx, actorId, "ORDER_CREATED", "Order", order.id);
    return order;
  });
}

export async function submitPaymentEvidence(
  prisma: PrismaClient,
  actorId: string,
  orderId: string,
  assetId: string,
) {
  await rateLimit(prisma, "payment-evidence", actorId, 5, 60 * 60_000);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, actorId, "EMPLOYER");
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        employer: { include: { user: true } },
        job: true,
        payments: true,
      },
    });
    if (!order || order.employer.userId !== actorId)
      throw new DomainError("Order tidak ditemukan.");
    if (order.gatewayOrderId && !order.manualFallbackEnabled)
      throw new DomainError(
        "Batalkan invoice gateway melalui admin sebelum menggunakan pembayaran manual.",
      );
    if (
      order.status !== "PENDING" ||
      !order.invoiceExpiresAt ||
      order.invoiceExpiresAt <= new Date()
    )
      throw new DomainError("Order sudah dibayar atau kedaluwarsa.");
    if (order.payments.some((p) => p.status === "PENDING"))
      throw new DomainError("Bukti pembayaran sebelumnya masih diperiksa.");
    const asset = await tx.storedAsset.findFirst({
      where: {
        id: assetId,
        ownerId: actorId,
        purpose: "PAYMENT",
        temporary: true,
      },
    });
    if (!asset) throw new DomainError("Bukti pembayaran tidak valid.");
    const payment = await tx.payment.create({
      data: { orderId, evidenceAssetId: asset.id },
    });
    await tx.storedAsset.update({
      where: { id: asset.id },
      data: { temporary: false },
    });
    await enqueueEmail(
      tx,
      order.employer.user.email,
      `payment:${payment.id}:received`,
      {
        type: "payment_received",
        name: order.employer.user.name,
        jobTitle: order.job.title,
      },
    );
    await audit(
      tx,
      actorId,
      "PAYMENT_EVIDENCE_SUBMITTED",
      "Payment",
      payment.id,
    );
    return payment;
  });
}

export async function reviewPayment(
  prisma: PrismaClient,
  adminId: string,
  paymentId: string,
  approved: boolean,
  reason: string,
) {
  if (!approved && reason.trim().length < 5)
    throw new DomainError("Alasan penolakan wajib diisi.");
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          include: { job: true, employer: { include: { user: true } } },
        },
      },
    });
    if (!payment || payment.provider !== "MANUAL")
      throw new DomainError("Pembayaran tidak ditemukan.");
    if (payment.status !== "PENDING") return;
    if (payment.order.status !== "PENDING")
      throw new DomainError("Status order tidak dapat menerima pembayaran.");
    if (payment.order.gatewayOrderId && !payment.order.manualFallbackEnabled)
      throw new DomainError(
        "Invoice gateway harus direkonsiliasi sebelum persetujuan manual.",
      );
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: approved ? "PAID" : "REJECTED",
        verifiedAt: new Date(),
        verifiedBy: adminId,
        decisionReason: reason.slice(0, 1000),
      },
    });
    if (approved) {
      await tx.order.update({
        where: { id: payment.orderId },
        data: { status: "PAID", completedAt: new Date() },
      });
      await tx.job.update({
        where: { id: payment.order.jobId },
        data: { status: "UNDER_REVIEW" },
      });
      await recordMetric(tx, "payment");
    }
    const user = payment.order.employer.user;
    await enqueueEmail(
      tx,
      user.email,
      `payment:${payment.id}:${approved ? "approved" : "rejected"}`,
      approved
        ? {
            type: "payment_approved",
            name: user.name,
            jobTitle: payment.order.job.title,
          }
        : {
            type: "payment_rejected",
            name: user.name,
            jobTitle: payment.order.job.title,
            reason,
          },
    );
    await audit(
      tx,
      adminId,
      approved ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED",
      "Payment",
      payment.id,
    );
  });
}

export async function submitForReview(
  prisma: PrismaClient,
  actorId: string,
  jobId: string,
) {
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, actorId, jobId);
    if (
      !job.order ||
      job.order.status !== "PAID" ||
      !job.order.payments.some((p) => p.status === "PAID")
    )
      throw new DomainError("Pembayaran harus disetujui terlebih dahulu.");
    if (!["REVISION_REQUIRED", "AWAITING_PAYMENT"].includes(job.status))
      throw new DomainError("Lowongan tidak dapat diajukan pada status ini.");
    await tx.job.update({
      where: { id: jobId },
      data: { status: "UNDER_REVIEW", approvedRevision: null },
    });
    await audit(tx, actorId, "JOB_SUBMITTED", "Job", jobId);
  });
}

export async function reviewJob(
  prisma: PrismaClient,
  adminId: string,
  jobId: string,
  decision: "APPROVE" | "REVISION" | "REJECT",
  notes: string,
  revision: number,
) {
  if (decision !== "APPROVE" && notes.trim().length < 5)
    throw new DomainError("Catatan keputusan wajib diisi.");
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, adminId, jobId, true);
    if (job.revision !== revision)
      throw new DomainError("Konten lowongan berubah. Periksa versi terbaru.");
    if (job.status !== "UNDER_REVIEW" || job.takenDownAt)
      throw new DomainError("Lowongan tidak berada dalam antrean moderasi.");
    if (
      decision === "APPROVE" &&
      (job.order?.status !== "PAID" ||
        !job.order.payments.some((p) => p.status === "PAID"))
    )
      throw new DomainError("Pembayaran belum valid.");
    const review = await tx.moderationReview.create({
      data: {
        jobId,
        actorId: adminId,
        revision,
        decision,
        notes: notes.slice(0, 3000),
      },
    });
    await tx.job.update({
      where: { id: jobId },
      data: {
        status:
          decision === "APPROVE"
            ? "SCHEDULED"
            : decision === "REVISION"
              ? "REVISION_REQUIRED"
              : "REJECTED",
        approvedRevision: decision === "APPROVE" ? revision : null,
        scheduledFor: null,
        scheduleError: null,
      },
    });
    const user = job.employer.user;
    await enqueueEmail(
      tx,
      user.email,
      `review:${review.id}`,
      decision === "APPROVE"
        ? { type: "moderation_approved", name: user.name, jobTitle: job.title }
        : decision === "REVISION"
          ? {
              type: "moderation_revision",
              name: user.name,
              jobTitle: job.title,
              notes,
            }
          : {
              type: "moderation_rejected",
              name: user.name,
              jobTitle: job.title,
              reason: notes,
            },
    );
    await audit(tx, adminId, `MODERATION_${decision}`, "Job", jobId, {
      revision,
    });
  });
}

export async function publishJob(
  prisma: PrismaClient,
  adminId: string,
  jobId: string,
  now = new Date(),
  publishNow = false,
) {
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, adminId, jobId, true);
    if (job.status === "PUBLISHED") return job;
    if (!publishNow && job.scheduledFor && job.scheduledFor > now)
      throw new DomainError("Waktu publikasi terjadwal belum tiba.");
    const settings = await siteSettings(tx);
    if (
      job.status !== "SCHEDULED" ||
      job.approvedRevision !== job.revision ||
      job.order?.status !== "PAID" ||
      !job.order.payments.some((p) => p.status === "PAID")
    )
      throw new DomainError(
        "Publikasi memerlukan pembayaran valid dan persetujuan versi terbaru.",
      );
    if (
      !job.employer.company?.active ||
      (settings.requireCompanyVerification &&
        !job.employer.company.verifiedAt) ||
      job.employer.user.suspendedAt ||
      job.employer.user.closedAt ||
      job.takenDownAt
    )
      throw new DomainError(
        "Perusahaan atau akun belum memenuhi persyaratan publikasi.",
      );
    const expiresAt =
      job.expiresAt ??
      new Date(now.getTime() + job.order.durationDaysSnapshot * 86_400_000);
    if (expiresAt <= now)
      throw new DomainError("Masa tayang telah berakhir. Buat lowongan baru.");
    const version = job.publicationVersion + 1;
    const published = await tx.job.update({
      where: { id: job.id },
      data: {
        status: "PUBLISHED",
        publicationVersion: version,
        publishedAt: job.publishedAt ?? now,
        expiresAt,
        scheduledFor: null,
        scheduleError: null,
      },
    });
    const channels = await tx.socialChannel.findMany({
      where: {
        active: true,
        verifiedAt: { not: null },
        accountId: { not: null },
        platform: { not: null },
      },
    });
    const url = appUrl(`/lowongan/${job.slug}`);
    await tx.autopostJob.create({
      data: {
        jobId,
        publicationVersion: version,
        snapshot: {
          title: job.title,
          company: job.employer.company.name,
          summary: job.summary,
          region: job.region,
          salaryMin: job.salaryMin,
          salaryMax: job.salaryMax,
          url,
        },
        results: {
          create: channels.map((channel) => ({
            channelId: channel.id,
            accountIdSnapshot: channel.accountId,
            platformSnapshot: channel.platform,
            captionSnapshot: `${job.title}\n${job.employer.company!.name} · ${job.region}\n${job.summary}\n\nLamar gratis: ${url}?utm_source=${encodeURIComponent(channel.key)}&utm_medium=social&utm_campaign=job\n#LokerBali #LowonganBali`,
          })),
        },
      },
    });
    await enqueueEmail(
      tx,
      job.employer.user.email,
      `job:${jobId}:published:${version}`,
      {
        type: "job_published",
        name: job.employer.user.name,
        jobTitle: job.title,
        jobUrl: url,
      },
    );
    await recordMetric(tx, "publish", {}, now);
    await audit(tx, adminId, "JOB_PUBLISHED", "Job", jobId, {
      publicationVersion: version,
    });
    return published;
  });
}

export const publicJobWhere = (now = new Date()): Prisma.JobWhereInput => ({
  status: "PUBLISHED",
  expiresAt: { gt: now },
  takenDownAt: null,
  employer: {
    user: { suspendedAt: null, closedAt: null, emailVerifiedAt: { not: null } },
    company: { is: { active: true } },
  },
});

export async function submitApplication(
  prisma: PrismaClient,
  jobId: string,
  input: unknown,
  resumeAssetId?: string,
  now = new Date(),
) {
  const values = candidateInput.parse(input);
  await rateLimit(
    prisma,
    "application-email",
    values.email,
    10,
    60 * 60_000,
    now,
  );
  return transaction(prisma, async (tx) => {
    const job = await tx.job.findFirst({
      where: { id: jobId, ...publicJobWhere(now) },
      include: { employer: { include: { user: true, company: true } } },
    });
    if (!job || job.applicationMethod !== "INTERNAL")
      throw new DomainError("Lowongan ini sudah tidak menerima lamaran.");
    const existing = await tx.jobApplication.findUnique({
      where: { jobId_email: { jobId, email: values.email } },
    });
    if (existing) return existing.id;
    if (
      resumeAssetId &&
      !(await tx.storedAsset.findFirst({
        where: { id: resumeAssetId, purpose: "RESUME", jobId, temporary: true },
      }))
    )
      throw new DomainError("CV tidak valid.");
    const application = await tx.jobApplication.create({
      data: {
        jobId,
        name: values.name,
        email: values.email,
        phone: values.phone,
        coverLetter: values.coverLetter,
        resumeAssetId,
        consentAt: now,
        privacyVersion: LEGAL_VERSION,
      },
    });
    if (resumeAssetId)
      await tx.storedAsset.update({
        where: { id: resumeAssetId },
        data: { temporary: false },
      });
    await tx.consentRecord.create({
      data: {
        applicationId: application.id,
        subjectHash: pseudonym(values.email),
        purpose: "JOB_APPLICATION",
        version: application.privacyVersion,
        createdAt: now,
      },
    });
    await enqueueEmail(
      tx,
      job.employer.user.email,
      `application:${application.id}:received`,
      {
        type: "application_received",
        name: job.employer.user.name,
        jobTitle: job.title,
        applicantName: values.name,
      },
    );
    await enqueueEmail(
      tx,
      values.email,
      `application:${application.id}:submitted`,
      {
        type: "application_submitted",
        name: values.name,
        jobTitle: job.title,
        companyName: job.employer.company!.name,
      },
    );
    await recordMetric(tx, "application", {}, now);
    return application.id;
  });
}

export async function reportJob(
  prisma: PrismaClient,
  jobId: string,
  input: unknown,
) {
  const value = z
    .object({
      reason: z.enum(["SCAM", "CANDIDATE_FEE", "DISCRIMINATION", "OTHER"]),
      details: z.string().trim().min(10).max(2000),
      website: z.literal(""),
    })
    .parse(input);
  const job = await prisma.job.findFirst({
    where: { id: jobId, ...publicJobWhere() },
    select: { id: true },
  });
  if (!job) throw new DomainError("Lowongan tidak ditemukan.");
  return prisma.jobReport.create({
    data: { jobId, reason: value.reason, details: value.details },
  });
}

export async function savePlan(
  prisma: PrismaClient,
  adminId: string,
  input: unknown,
  id?: string,
) {
  const data = planInput.parse(input);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const plan = id
      ? await tx.postingPlan.update({ where: { id }, data })
      : await tx.postingPlan.create({ data });
    await audit(tx, adminId, "PLAN_SAVED", "PostingPlan", plan.id);
    return plan;
  });
}

export async function suspendUser(
  prisma: PrismaClient,
  adminId: string,
  userId: string,
  suspended: boolean,
) {
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    if (adminId === userId)
      throw new DomainError("Anda tidak dapat menangguhkan akun sendiri.");
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (
      suspended &&
      user.role === "ADMIN" &&
      (await tx.user.count({
        where: {
          role: "ADMIN",
          suspendedAt: null,
          closedAt: null,
          emailVerifiedAt: { not: null },
        },
      })) <= 1
    )
      throw new DomainError("Admin aktif terakhir tidak dapat ditangguhkan.");
    await tx.user.update({
      where: { id: userId },
      data: {
        suspendedAt: suspended ? new Date() : null,
        sessionVersion: { increment: 1 },
      },
    });
    await audit(
      tx,
      adminId,
      suspended ? "USER_SUSPENDED" : "USER_RESTORED",
      "User",
      userId,
    );
  });
}

export async function verifyCompany(
  prisma: PrismaClient,
  adminId: string,
  id: string,
  verified: boolean,
  active: boolean,
) {
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const company = await tx.company.update({
      where: { id },
      data: { verifiedAt: verified ? new Date() : null, active },
    });
    await tx.employerProfile.update({
      where: { id: company.employerId },
      data: { verifiedAt: company.verifiedAt },
    });
    if (!verified || !active)
      await tx.job.updateMany({
        where: {
          employerId: company.employerId,
          status: { in: ["PUBLISHED", "SCHEDULED"] },
        },
        data: { status: "UNDER_REVIEW", approvedRevision: null },
      });
    await audit(tx, adminId, "COMPANY_REVIEWED", "Company", id, {
      verified,
      active,
    });
  });
}

export async function resolveReport(
  prisma: PrismaClient,
  adminId: string,
  id: string,
  takedown: boolean,
  notes: string,
) {
  if (notes.trim().length < 5)
    throw new DomainError("Catatan penyelesaian wajib diisi.");
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const report = await tx.jobReport.findUniqueOrThrow({ where: { id } });
    if (report.resolvedAt) return;
    if (takedown)
      await tx.job.update({
        where: { id: report.jobId },
        data: {
          status: "REJECTED",
          approvedRevision: null,
          takenDownAt: new Date(),
        },
      });
    await tx.jobReport.update({
      where: { id },
      data: {
        resolvedAt: new Date(),
        resolvedBy: adminId,
        resolution: notes.slice(0, 2000),
      },
    });
    await audit(
      tx,
      adminId,
      takedown ? "REPORT_TAKEDOWN" : "REPORT_DISMISSED",
      "JobReport",
      id,
    );
  });
}

export async function deleteDraft(
  prisma: PrismaClient,
  actorId: string,
  id: string,
) {
  return transaction(prisma, async (tx) => {
    const job = await ownedJob(tx, actorId, id);
    if (job.status !== "DRAFT" || job.order || job.publishedAt)
      throw new DomainError(
        "Hanya draft yang belum memiliki order dapat dihapus.",
      );
    await tx.job.delete({ where: { id } });
    await audit(tx, actorId, "DRAFT_DELETED", "Job", id);
  });
}

export async function reopenManualOrder(
  prisma: PrismaClient,
  adminId: string,
  id: string,
) {
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const order = await tx.order.findUniqueOrThrow({
      where: { id },
      include: { payments: true },
    });
    if (
      !["EXPIRED", "CANCELLED"].includes(order.status) ||
      (order.gatewayOrderId && !order.manualFallbackEnabled) ||
      order.payments.some((p) => p.status === "PAID" || p.status === "REFUNDED")
    )
      throw new DomainError(
        "Order ini tidak dapat dibuka kembali untuk pembayaran manual.",
      );
    await tx.order.update({
      where: { id },
      data: {
        status: "PENDING",
        invoiceExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      },
    });
    await tx.job.update({
      where: { id: order.jobId },
      data: { status: "AWAITING_PAYMENT" },
    });
    await audit(tx, adminId, "MANUAL_ORDER_REOPENED", "Order", id);
  });
}
