import { describe, expect, it } from "vitest";
import { testDatabase } from "./harness";
import {
  actors,
  candidateValues,
  jobValues,
  testRefundPolicyHash,
} from "./fixtures";
import {
  checkout,
  publishJob,
  reviewJob,
  reviewPayment,
  saveJob,
  submitApplication,
  submitPaymentEvidence,
  submitForReview,
  resolveReport,
  reportJob,
} from "../../lib/marketplace";
import { searchPublicJobs } from "../../lib/catalogue";
import {
  expireAndRemind,
  publishScheduled,
  schedulePublication,
} from "../../lib/operations";
const { prisma } = testDatabase();
async function paid() {
  const a = await actors(prisma);
  const order = await checkout(
    prisma,
    a.employer.id,
    a.job.id,
    a.plan.id,
    testRefundPolicyHash,
  );
  const asset = await prisma.storedAsset.create({
    data: {
      ownerId: a.employer.id,
      purpose: "PAYMENT",
      mimeType: "image/png",
      size: 8,
    },
  });
  const payment = await submitPaymentEvidence(
    prisma,
    a.employer.id,
    order.id,
    asset.id,
  );
  await reviewPayment(
    prisma,
    a.admin.id,
    payment.id,
    true,
    "Transfer terverifikasi",
  );
  return { ...a, order, payment };
}
describe("employer-to-publication workflow", () => {
  it("rejects cross-owner changes and non-admin decisions", async () => {
    const a = await actors(prisma);
    await expect(
      saveJob(prisma, a.other.id, jobValues, a.job.id, 0),
    ).rejects.toThrow();
    await expect(
      checkout(prisma, a.other.id, a.job.id, a.plan.id, testRefundPolicyHash),
    ).rejects.toThrow();
    await expect(
      reviewJob(prisma, a.employer.id, a.job.id, "APPROVE", "", 0),
    ).rejects.toThrow("akses");
    await expect(publishJob(prisma, a.employer.id, a.job.id)).rejects.toThrow(
      "akses",
    );
  });
  it("requires paid order and current moderation approval; snapshots the original plan", async () => {
    const a = await actors(prisma);
    await expect(publishJob(prisma, a.admin.id, a.job.id)).rejects.toThrow(
      "pembayaran",
    );
    const order = await checkout(
      prisma,
      a.employer.id,
      a.job.id,
      a.plan.id,
      testRefundPolicyHash,
    );
    await prisma.postingPlan.update({
      where: { id: a.plan.id },
      data: { price: 999999, durationDays: 1 },
    });
    expect(
      await checkout(
        prisma,
        a.employer.id,
        a.job.id,
        a.plan.id,
        testRefundPolicyHash,
      ),
    ).toMatchObject({
      id: order.id,
      priceSnapshot: 100000,
      durationDaysSnapshot: 30,
    });
    await expect(
      reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0),
    ).rejects.toThrow();
  });
  it("publishes exactly once under concurrent requests, with one queue task and email", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    await Promise.all([
      publishJob(prisma, a.admin.id, a.job.id),
      publishJob(prisma, a.admin.id, a.job.id),
    ]);
    expect(await prisma.autopostJob.count()).toBe(1);
    expect(
      await prisma.emailDelivery.count({ where: { event: "job_published" } }),
    ).toBe(1);
    expect(
      (await prisma.job.findUniqueOrThrow({ where: { id: a.job.id } }))
        .publicationVersion,
    ).toBe(1);
  });
  it("requires another review after edits and does not extend a paid term when republishing", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    const first = await publishJob(prisma, a.admin.id, a.job.id);
    await saveJob(
      prisma,
      a.employer.id,
      { ...jobValues, title: "Barista Senior Bali" },
      a.job.id,
      0,
    );
    await expect(publishJob(prisma, a.admin.id, a.job.id)).rejects.toThrow();
    await expect(
      saveJob(prisma, a.employer.id, jobValues, a.job.id, 0),
    ).rejects.toThrow("Muat ulang");
    await submitForReview(prisma, a.employer.id, a.job.id);
    await expect(
      reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0),
    ).rejects.toThrow("versi terbaru");
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 1);
    const second = await publishJob(prisma, a.admin.id, a.job.id);
    expect(second.expiresAt).toEqual(first.expiresAt);
    expect(second.publicationVersion).toBe(2);
  });
  it("persists consent once, rejects duplicates, and refuses expired or unpublished applications", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    const published = await publishJob(prisma, a.admin.id, a.job.id);
    await expect(
      submitApplication(prisma, a.job.id, {
        ...candidateValues,
        consent: false,
      }),
    ).rejects.toThrow();
    const id = await submitApplication(prisma, a.job.id, candidateValues);
    expect(await submitApplication(prisma, a.job.id, candidateValues)).toBe(id);
    expect(await prisma.jobApplication.count()).toBe(1);
    expect(await prisma.consentRecord.count()).toBe(1);
    expect(
      await prisma.emailDelivery.count({
        where: { event: "application_received" },
      }),
    ).toBe(1);
    await expect(
      submitApplication(
        prisma,
        a.job.id,
        { ...candidateValues, email: "new@example.test" },
        undefined,
        new Date(published.expiresAt!.getTime() + 1),
      ),
    ).rejects.toThrow("tidak menerima");
  });
  it("filters and paginates only live jobs, including suspension and salary bounds", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    await publishJob(prisma, a.admin.id, a.job.id);
    await saveJob(prisma, a.employer.id, {
      ...jobValues,
      title: "Draft Rahasia",
    });
    expect(
      (
        await searchPublicJobs(prisma, {
          q: "kopi",
          region: "Badung",
          workType: "Full-time",
          workplace: "On-site",
          experience: "1–2 tahun",
          salaryMin: "5000000",
        })
      ).total,
    ).toBe(1);
    expect((await searchPublicJobs(prisma, { q: "Rahasia" })).total).toBe(0);
    expect((await searchPublicJobs(prisma, { region: "Denpasar" })).total).toBe(
      0,
    );
    expect(
      (await searchPublicJobs(prisma, { page: "2" }, new Date(), 1)).jobs,
    ).toHaveLength(0);
    await prisma.user.update({
      where: { id: a.employer.id },
      data: { suspendedAt: new Date() },
    });
    expect((await searchPublicJobs(prisma)).total).toBe(0);
  });
  it("expires jobs and sends reminders once across repeated maintenance runs", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    const job = await publishJob(prisma, a.admin.id, a.job.id);
    const reminderAt = new Date(job.expiresAt!.getTime() - 2 * 86_400_000);
    await expireAndRemind(prisma, reminderAt);
    await expireAndRemind(prisma, reminderAt);
    expect(
      await prisma.emailDelivery.count({ where: { event: "job_expiring" } }),
    ).toBe(1);
    const expiredAt = new Date(job.expiresAt!.getTime() + 1);
    await expireAndRemind(prisma, expiredAt);
    await expireAndRemind(prisma, expiredAt);
    expect(
      await prisma.emailDelivery.count({ where: { event: "job_expired" } }),
    ).toBe(1);
    expect(
      (await prisma.job.findUniqueOrThrow({ where: { id: job.id } })).status,
    ).toBe("EXPIRED");
  });
  it("enforces scheduled publication times and rechecks approval before cron publishes", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    const when = new Date(Date.now() + 60 * 60_000);
    await schedulePublication(prisma, a.admin.id, a.job.id, when);
    await expect(publishJob(prisma, a.admin.id, a.job.id)).rejects.toThrow(
      "belum tiba",
    );
    expect(
      (await publishScheduled(prisma, new Date(when.getTime() + 1))).published,
    ).toBe(1);
    expect(
      (await publishScheduled(prisma, new Date(when.getTime() + 1))).published,
    ).toBe(0);
  });
  it("takes a reported scam out of listings and application intake", async () => {
    const a = await paid();
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    await publishJob(prisma, a.admin.id, a.job.id);
    const report = await reportJob(prisma, a.job.id, {
      reason: "CANDIDATE_FEE",
      details: "Perekrut meminta transfer sebelum wawancara.",
      website: "",
    });
    await expect(
      resolveReport(
        prisma,
        a.employer.id,
        report.id,
        true,
        "Terbukti meminta biaya",
      ),
    ).rejects.toThrow();
    await resolveReport(
      prisma,
      a.admin.id,
      report.id,
      true,
      "Terbukti meminta biaya",
    );
    expect((await searchPublicJobs(prisma)).total).toBe(0);
    await expect(
      submitApplication(prisma, a.job.id, candidateValues),
    ).rejects.toThrow("tidak menerima");
  });
});
