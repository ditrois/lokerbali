import { expect, it, vi } from "vitest";
import { testDatabase } from "./harness";
import sharp from "sharp";
import { storeAsset, type MediaStorage } from "../../lib/assets";
import { cleanupTemporaryAssets } from "../../lib/operations";
import { actors, candidateValues, testRefundPolicyHash } from "./fixtures";
import {
  checkout,
  deleteDraft,
  reopenManualOrder,
  submitApplication,
} from "../../lib/marketplace";
import { applyRetention, setRetentionHold } from "../../lib/operations";
import {
  processAutopost,
  reconcileSocialResult,
  retryAutopost,
} from "../../lib/social/worker";
import {
  SocialProviderError,
  type SocialProvider,
} from "../../lib/social/zernio";
const { prisma } = testDatabase();

it("deletes only an owner's unpaid draft and preserves paid job/order history", async () => {
  const a = await actors(prisma);
  await expect(deleteDraft(prisma, a.other.id, a.job.id)).rejects.toThrow();
  const order = await checkout(
    prisma,
    a.employer.id,
    a.job.id,
    a.plan.id,
    testRefundPolicyHash,
  );
  await expect(deleteDraft(prisma, a.employer.id, a.job.id)).rejects.toThrow(
    "Hanya draft",
  );
  expect(
    await prisma.order.findUnique({ where: { id: order.id } }),
  ).not.toBeNull();
  const draft = await prisma.job.create({
    data: {
      ...a.job,
      id: undefined,
      slug: "deletable-draft",
      employerId: a.job.employerId,
    },
  });
  await deleteDraft(prisma, a.employer.id, draft.id);
  expect(await prisma.job.findUnique({ where: { id: draft.id } })).toBeNull();
  expect(
    await prisma.auditLog.count({
      where: { action: "DRAFT_DELETED", entityId: draft.id },
    }),
  ).toBe(1);
});

it("lets admin reopen an expired unpaid manual invoice without rewriting its package snapshot", async () => {
  const a = await actors(prisma);
  const order = await checkout(
    prisma,
    a.employer.id,
    a.job.id,
    a.plan.id,
    testRefundPolicyHash,
  );
  await prisma.order.update({
    where: { id: order.id },
    data: { status: "EXPIRED" },
  });
  await prisma.postingPlan.update({
    where: { id: a.plan.id },
    data: {
      price: 999999,
      durationDays: 1,
      name: "Changed plan",
      benefits: ["New benefit"],
    },
  });
  await expect(
    reopenManualOrder(prisma, a.employer.id, order.id),
  ).rejects.toThrow("akses");
  await reopenManualOrder(prisma, a.admin.id, order.id);
  expect(await prisma.order.findFirst()).toMatchObject({
    status: "PENDING",
    priceSnapshot: 100000,
    durationDaysSnapshot: 30,
    planNameSnapshot: "Test plan",
    benefitsSnapshot: [],
  });
});

it("lets only admin set/release audited legal holds and keeps held applications intact", async () => {
  const a = await actors(prisma);
  await prisma.job.update({
    where: { id: a.job.id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
    },
  });
  const id = await submitApplication(prisma, a.job.id, candidateValues);
  await expect(
    setRetentionHold(
      prisma,
      a.employer.id,
      "APPLICATION",
      id,
      true,
      "LEGAL_DISPUTE",
    ),
  ).rejects.toThrow("akses");
  await setRetentionHold(
    prisma,
    a.admin.id,
    "APPLICATION",
    id,
    true,
    "LEGAL_DISPUTE",
  );
  const future = new Date(Date.now() + 731 * 86_400_000);
  await applyRetention(prisma, future);
  expect((await prisma.jobApplication.findFirstOrThrow()).name).toBe(
    candidateValues.name,
  );
  await setRetentionHold(
    prisma,
    a.admin.id,
    "APPLICATION",
    id,
    false,
    "RESOLVED",
  );
  await applyRetention(prisma, future);
  expect((await prisma.jobApplication.findFirstOrThrow()).name).toBeNull();
  expect(
    await prisma.auditLog.count({
      where: {
        action: { in: ["RETENTION_HOLD_SET", "RETENTION_HOLD_RELEASED"] },
      },
    }),
  ).toBe(2);
});

async function queued() {
  const a = await actors(prisma);
  await prisma.job.update({
    where: { id: a.job.id },
    data: {
      status: "PUBLISHED",
      publicationVersion: 1,
      publishedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
    },
  });
  const channel = await prisma.socialChannel.create({
    data: {
      key: "instagram",
      name: "Instagram",
      active: true,
      verifiedAt: new Date(),
      accountId: "account-1",
      platform: "instagram",
    },
  });
  const caption =
    "Lowongan Barista\nLamar gratis: https://example.com/lowongan/barista";
  const task = await prisma.autopostJob.create({
    data: {
      jobId: a.job.id,
      publicationVersion: 1,
      snapshot: {
        title: "Barista",
        company: "Kopi Bali",
        summary: "Pekerjaan kopi yang ramah di Bali.",
        region: "Badung",
        salaryMin: null,
        salaryMax: null,
        url: "https://example.com/lowongan/barista",
      },
      results: {
        create: {
          channelId: channel.id,
          accountIdSnapshot: channel.accountId,
          platformSnapshot: channel.platform,
          captionSnapshot: caption,
        },
      },
    },
    include: { results: true },
  });
  return { ...a, caption, task, result: task.results[0] };
}
it("reconciles a known provider result after the dedup window, checking its target/content and never resending", async () => {
  const a = await queued();
  // A media-generation outage can exhaust the parent before a channel is sent.
  await prisma.autopostJob.update({
    where: { id: a.task.id },
    data: { status: "FAILED", finishedAt: new Date(), attempts: 10 },
  });
  await retryAutopost(prisma, a.admin.id, a.task.id);
  expect(
    await prisma.autopostJob.findUnique({ where: { id: a.task.id } }),
  ).toMatchObject({ status: "PENDING", finishedAt: null });
  await prisma.autopostResult.update({
    where: { id: a.result.id },
    data: {
      status: "FAILED",
      requiresReconciliation: true,
      firstAttemptAt: new Date(Date.now() - 25 * 60 * 60_000),
    },
  });
  await expect(retryAutopost(prisma, a.admin.id, a.task.id)).rejects.toThrow(
    "aman",
  );
  const provider: SocialProvider = {
    create: vi.fn(),
    get: vi.fn(async (id) => ({
      id,
      status: "published",
      content: a.caption,
      results: [
        {
          accountId: "account-1",
          status: "published",
          url: "https://example.com/post",
        },
      ],
    })),
    retry: vi.fn(),
    accounts: vi.fn(),
  };
  await reconcileSocialResult(
    prisma,
    a.admin.id,
    a.result.id,
    "known-post",
    provider,
  );
  await reconcileSocialResult(
    prisma,
    a.admin.id,
    a.result.id,
    "known-post",
    provider,
  );
  await processAutopost(prisma, provider);
  expect(provider.create).not.toHaveBeenCalled();
  expect(provider.retry).not.toHaveBeenCalled();
  expect((await prisma.autopostResult.findFirstOrThrow()).status).toBe(
    "SUCCEEDED",
  );
  expect(
    (
      await prisma.funnelMetric.findFirstOrThrow({
        where: { event: "autopost" },
      })
    ).count,
  ).toBe(1);
});

it("recovers a provider write whose response was lost using the original key, with one logical post", async () => {
  await queued();
  let committedKey: string | undefined;
  const provider: SocialProvider = {
    create: vi.fn(async (input) => {
      if (!committedKey) {
        committedKey = input.idempotencyKey;
        throw new SocialProviderError("PROVIDER_UNREACHABLE");
      }
      expect(input.idempotencyKey).toBe(committedKey);
      return {
        id: "already-created",
        status: "published",
        results: [
          {
            accountId: "account-1",
            status: "published",
            url: "https://example.com/post",
          },
        ],
      };
    }),
    get: vi.fn(),
    retry: vi.fn(),
    accounts: vi.fn(),
  };
  const now = new Date();
  await processAutopost(prisma, provider, { now });
  await processAutopost(prisma, provider, {
    now: new Date(now.getTime() + 2 * 60_000),
  });
  expect(provider.create).toHaveBeenCalledTimes(2);
  expect(
    await prisma.autopostResult.count({
      where: { status: "SUCCEEDED", externalPostId: "already-created" },
    }),
  ).toBe(1);
});

it("retains a cleanup inventory when a private upload response is lost", async () => {
  const bytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const storage: MediaStorage = {
    upload: vi.fn(async () => {
      throw new Error("Lost provider response");
    }),
    remove: vi.fn(async () => {}),
    download: vi.fn(),
  };
  await expect(
    storeAsset(
      prisma,
      {
        data: bytes,
        mimeType: "image/png",
        purpose: "PAYMENT",
        ownerId: "test-owner",
      },
      storage,
    ),
  ).rejects.toThrow();
  const pending = await prisma.storedAsset.findFirstOrThrow();
  expect(pending.temporary).toBe(true);
  expect(pending.data).toBeNull();
  expect(pending.publicId).toContain(`lokerbali/payment/${pending.id}`);
  await cleanupTemporaryAssets(
    prisma,
    new Date(Date.now() + 61 * 60_000),
    storage,
  );
  expect(storage.remove).toHaveBeenCalledWith(
    expect.objectContaining({ publicId: pending.publicId }),
  );
  expect(await prisma.storedAsset.count()).toBe(0);
});
