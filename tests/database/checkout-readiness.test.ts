import { expect, it, vi } from "vitest";
import { testDatabase } from "./harness";
import {
  actors,
  jobValues,
  testRefundPolicy,
  testRefundPolicyHash,
} from "./fixtures";
import { checkout, saveJob } from "../../lib/marketplace";
import { updateSettings, saveSocialChannel } from "../../lib/operations";
import { tokenHash } from "../../lib/security";
import type { SocialProvider } from "../../lib/social/zernio";

const { prisma } = testDatabase();

it("refuses enabling checkout without refund terms and preserves the closed setting", async () => {
  const a = await actors(prisma);
  const settings = await prisma.siteSettings.update({
    where: { id: "default" },
    data: { checkoutEnabled: false, refundPolicy: "" },
  });
  await expect(
    updateSettings(prisma, a.admin.id, {
      ...settings,
      checkoutEnabled: true,
      refundPolicy: "  ",
    }),
  ).rejects.toThrow("pengembalian dana");
  expect(
    await prisma.siteSettings.findUniqueOrThrow({ where: { id: "default" } }),
  ).toMatchObject({
    checkoutEnabled: false,
    refundPolicy: "",
  });
  expect(await prisma.order.count()).toBe(0);
});

it("blocks direct checkout for missing terms or a closed checkout even with an active plan", async () => {
  const a = await actors(prisma);
  await prisma.siteSettings.update({
    where: { id: "default" },
    data: { refundPolicy: " " },
  });
  await expect(
    checkout(prisma, a.employer.id, a.job.id, a.plan.id, testRefundPolicyHash),
  ).rejects.toThrow("belum dibuka");
  await prisma.siteSettings.update({
    where: { id: "default" },
    data: { refundPolicy: testRefundPolicy, checkoutEnabled: false },
  });
  await expect(
    checkout(prisma, a.employer.id, a.job.id, a.plan.id, testRefundPolicyHash),
  ).rejects.toThrow("belum dibuka");
  expect(await prisma.order.count()).toBe(0);
  expect(
    (await prisma.job.findUniqueOrThrow({ where: { id: a.job.id } })).status,
  ).toBe("DRAFT");
});

it("requires the displayed refund-policy version and preserves it on existing orders", async () => {
  const a = await actors(prisma);
  await expect(
    checkout(prisma, a.employer.id, a.job.id, a.plan.id, "unseen-policy"),
  ).rejects.toThrow("Muat ulang");
  expect(await prisma.order.count()).toBe(0);
  const order = await checkout(
    prisma,
    a.employer.id,
    a.job.id,
    a.plan.id,
    testRefundPolicyHash,
  );
  expect(order.refundPolicySnapshot).toBe(testRefundPolicy);

  const updatedPolicy =
    "TEST ONLY: changed synthetic policy for a later order; not approved commercial terms.";
  const settings = await prisma.siteSettings.findUniqueOrThrow({
    where: { id: "default" },
  });
  await updateSettings(prisma, a.admin.id, {
    ...settings,
    refundPolicy: updatedPolicy,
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
    refundPolicySnapshot: testRefundPolicy,
  });
  const secondJob = await saveJob(prisma, a.employer.id, {
    ...jobValues,
    title: "Barista Kontrak Kedua",
  });
  await expect(
    checkout(
      prisma,
      a.employer.id,
      secondJob.id,
      a.plan.id,
      testRefundPolicyHash,
    ),
  ).rejects.toThrow("Muat ulang");
  expect(
    (
      await checkout(
        prisma,
        a.employer.id,
        secondJob.id,
        a.plan.id,
        tokenHash(updatedPolicy),
      )
    ).refundPolicySnapshot,
  ).toBe(updatedPolicy);
  expect(
    (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
      .refundPolicySnapshot,
  ).toBe(testRefundPolicy);
});

it("refuses activating TikTok through the generic image channel without consent/creator support", async () => {
  const a = await actors(prisma);
  const accounts = vi.fn(async () => [
    { id: "test-only-tiktok", platform: "tiktok", name: "Test only" },
  ]);
  await expect(
    saveSocialChannel(
      prisma,
      a.admin.id,
      {
        key: "tiktok",
        name: "TikTok test-only account",
        accountId: "test-only-tiktok",
        platform: "tiktok",
        active: true,
      },
      { accounts } as unknown as SocialProvider,
    ),
  ).rejects.toThrow();
  expect(accounts).not.toHaveBeenCalled();
  expect(await prisma.socialChannel.count()).toBe(0);
});
