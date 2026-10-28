import type { PrismaClient } from "@prisma/client";
import {
  actors,
  jobValues,
  testPassword,
  testRefundPolicy,
} from "../tests/database/fixtures";
import { jobs as catalogue } from "../lib/jobs";
export { testPassword, testRefundPolicy };
export async function seedBrowserData(prisma: PrismaClient) {
  if (process.env.APP_ENV !== "test")
    throw new Error(
      "Browser fixtures are test-only; never seed them into production.",
    );
  const a = await actors(prisma);
  const now = new Date();
  const { noCandidateFees, ...jobData } = jobValues;
  void noCandidateFees;
  for (const item of catalogue) {
    const job = await prisma.job.create({
      data: {
        ...jobData,
        employerId: a.job.employerId,
        title: item.title,
        slug: item.slug,
        summary: item.summary,
        region: item.region,
        category: item.category,
        workType: item.workType,
        workplace: item.workplace,
        status: "PUBLISHED",
        approvedRevision: 0,
        publicationVersion: 1,
        publishedAt: now,
        expiresAt: new Date(now.getTime() + 30 * 86_400_000),
      },
    });
    await prisma.order.create({
      data: {
        jobId: job.id,
        employerId: job.employerId,
        planId: a.plan.id,
        priceSnapshot: a.plan.price,
        durationDaysSnapshot: 30,
        status: "PAID",
        featuredSnapshot: item.featured ?? false,
        payments: { create: { status: "PAID", provider: "TEST_FIXTURE" } },
      },
    });
  }
}
