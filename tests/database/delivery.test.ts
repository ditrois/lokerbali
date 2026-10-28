import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { testDatabase } from "./harness";
import { actors } from "./fixtures";
import { enqueueEmail, processEmailOutbox } from "../../lib/email/outbox";
import { encrypt } from "../../lib/security";
import { processAutopost, retryAutopost } from "../../lib/social/worker";
import { renderSocialImage } from "../../lib/social/media";
import {
  SocialProviderError,
  type SocialProvider,
} from "../../lib/social/zernio";
const { prisma } = testDatabase();
const snapshot = {
  title: "Barista <script>pas de script</script>",
  company: "Kopi & Bali",
  summary: "Bekerja bersama tim lokal yang ramah di Bali.",
  region: "Badung",
  salaryMin: 4000000,
  salaryMax: 6000000,
  url: "https://example.com/lowongan/barista",
};
async function taskFixture() {
  const a = await actors(prisma);
  const job = await prisma.job.update({
    where: { id: a.job.id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
      publicationVersion: 1,
    },
  });
  const channels = await Promise.all(
    ["instagram", "facebook"].map((key) =>
      prisma.socialChannel.create({
        data: {
          key,
          name: key,
          active: true,
          verifiedAt: new Date(),
          accountId: key,
          platform: key,
        },
      }),
    ),
  );
  const task = await prisma.autopostJob.create({
    data: {
      jobId: job.id,
      publicationVersion: 1,
      snapshot,
      results: {
        create: channels.map((c) => ({
          channelId: c.id,
          accountIdSnapshot: c.accountId,
          platformSnapshot: c.platform,
          captionSnapshot:
            "Lowongan Barista https://example.com/lowongan/barista",
        })),
      },
    },
  });
  return { ...a, task };
}
function socialMock(failFacebook = false) {
  const states = new Map<string, "published" | "failed">();
  const provider: SocialProvider = {
    create: vi.fn(async (input) => {
      const id = `post-${input.accountId}`;
      const state =
        failFacebook && input.accountId === "facebook" ? "failed" : "published";
      states.set(id, state);
      return {
        id,
        status: state,
        results: [
          {
            accountId: input.accountId,
            status: state,
            url: state === "published" ? `https://example.com/${id}` : null,
          },
        ],
      };
    }),
    get: vi.fn(async (id) => ({
      id,
      status: states.get(id) ?? "published",
      results: [
        {
          accountId: id.replace("post-", ""),
          status: states.get(id) ?? "published",
          url: `https://example.com/${id}`,
        },
      ],
    })),
    retry: vi.fn(async (id) => {
      states.set(id, "published");
      return {
        id,
        status: "published",
        results: [
          {
            accountId: id.replace("post-", ""),
            status: "published",
            url: `https://example.com/${id}`,
          },
        ],
      };
    }),
    accounts: vi.fn(async () => []),
  };
  return provider;
}
describe("durable delivery", () => {
  it("atomically claims an email across competing workers and retains only one delivery", async () => {
    await prisma.$transaction(async (tx) => {
      await enqueueEmail(tx, "person@example.test", "test:once", {
        type: "job_expired",
        name: "Made",
        jobTitle: "Barista",
      });
    });
    const transport = { send: vi.fn(async () => ({ id: "email-once" })) };
    await Promise.all([
      processEmailOutbox(prisma, transport),
      processEmailOutbox(prisma, transport),
    ]);
    expect(transport.send).toHaveBeenCalledTimes(1);
    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: "test:once" }),
    );
    expect(
      await prisma.emailDelivery.findUnique({
        where: { idempotencyKey: "test:once" },
      }),
    ).toMatchObject({ status: "SENT", payloadEncrypted: null });
  });
  it("recovers a stale email claim with the same provider key and redacts provider failures", async () => {
    const now = new Date();
    await prisma.emailDelivery.create({
      data: {
        idempotencyKey: "test:retry",
        event: "job_expired",
        recipient: "person@example.test",
        status: "SENDING",
        lockedAt: new Date(now.getTime() - 6 * 60_000),
        firstAttemptAt: new Date(now.getTime() - 7 * 60_000),
        payloadEncrypted: encrypt({
          type: "job_expired",
          name: "Made",
          jobTitle: "Barista",
        }),
      },
    });
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error("secret_token person@example.test"))
      .mockResolvedValue({ id: "recovered" });
    await processEmailOutbox(prisma, { send }, now);
    expect((await prisma.emailDelivery.findFirstOrThrow()).lastError).toBe(
      "PROVIDER_DELIVERY_FAILED",
    );
    await processEmailOutbox(
      prisma,
      { send },
      new Date(now.getTime() + 10 * 60_000),
    );
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls.map((call) => call[0].idempotencyKey)).toEqual([
      "test:retry",
      "test:retry",
    ]);
  });
  it("stops email retries before the provider idempotency window expires", async () => {
    const now = new Date();
    await prisma.emailDelivery.create({
      data: {
        idempotencyKey: "test:old",
        event: "job_expired",
        recipient: "person@example.test",
        status: "FAILED",
        firstAttemptAt: new Date(now.getTime() - 24 * 60 * 60_000),
        payloadEncrypted: encrypt({
          type: "job_expired",
          name: "Made",
          jobTitle: "Barista",
        }),
      },
    });
    const send = vi.fn();
    await processEmailOutbox(prisma, { send }, now);
    expect(send).not.toHaveBeenCalled();
    expect(
      (await prisma.emailDelivery.findFirstOrThrow()).terminalAt,
    ).not.toBeNull();
  });
  it("renders deterministic square/story assets with verified dimensions", async () => {
    const square = await renderSocialImage(snapshot, "square");
    expect(await renderSocialImage(snapshot, "square")).toEqual(square);
    expect(await sharp(square).metadata()).toMatchObject({
      width: 1080,
      height: 1080,
      format: "png",
    });
    expect(
      await sharp(await renderSocialImage(snapshot, "story")).metadata(),
    ).toMatchObject({ width: 1080, height: 1920 });
  });
  it("does not duplicate channel creates when workers compete, and reuses publication assets", async () => {
    await taskFixture();
    const provider = socialMock();
    await Promise.all([
      processAutopost(prisma, provider),
      processAutopost(prisma, provider),
    ]);
    expect(provider.create).toHaveBeenCalledTimes(2);
    expect(await prisma.socialAsset.count()).toBe(2);
    expect((await prisma.autopostJob.findFirstOrThrow()).status).toBe(
      "SUCCEEDED",
    );
    await processAutopost(prisma, provider);
    expect(provider.create).toHaveBeenCalledTimes(2);
  });
  it("retries only the failed channel and polls the original provider post before retrying", async () => {
    const a = await taskFixture();
    const provider = socialMock(true);
    const now = new Date();
    await processAutopost(prisma, provider, { now });
    expect((await prisma.autopostJob.findFirstOrThrow()).status).toBe(
      "PARTIAL",
    );
    await retryAutopost(prisma, a.admin.id, a.task.id);
    await processAutopost(prisma, provider, {
      now: new Date(now.getTime() + 2 * 60_000),
    });
    expect(provider.create).toHaveBeenCalledTimes(2);
    expect(provider.retry).toHaveBeenCalledTimes(1);
    expect(provider.get).toHaveBeenCalledWith("post-facebook");
    expect((await prisma.autopostJob.findFirstOrThrow()).status).toBe(
      "SUCCEEDED",
    );
    expect(await prisma.socialAsset.count()).toBe(2);
  });
  it("continues other channels after an ambiguous network failure and reuses its stable key", async () => {
    await taskFixture();
    const provider = socialMock();
    const create = provider.create;
    let failed = false;
    provider.create = vi.fn(async (input) => {
      if (input.accountId === "instagram" && !failed) {
        failed = true;
        throw new SocialProviderError("PROVIDER_UNREACHABLE");
      }
      return create(input);
    });
    const now = new Date();
    await processAutopost(prisma, provider, { now });
    expect(
      await prisma.autopostResult.count({ where: { status: "SUCCEEDED" } }),
    ).toBe(1);
    await processAutopost(prisma, provider, {
      now: new Date(now.getTime() + 2 * 60_000),
    });
    const instagramCalls = vi
      .mocked(provider.create)
      .mock.calls.map(([input]) => input)
      .filter((input) => input.accountId === "instagram");
    expect(instagramCalls).toHaveLength(2);
    expect(instagramCalls[0].idempotencyKey).toBe(
      instagramCalls[1].idempotencyKey,
    );
    expect(
      await prisma.autopostResult.count({ where: { status: "SUCCEEDED" } }),
    ).toBe(2);
  });
  it("recovers stale locks but refuses unknown-outcome creates beyond 24 hours", async () => {
    const a = await taskFixture();
    const now = new Date();
    await prisma.autopostJob.update({
      where: { id: a.task.id },
      data: {
        status: "PROCESSING",
        lockToken: "dead-worker",
        leaseExpiresAt: new Date(now.getTime() - 1),
      },
    });
    await prisma.autopostResult.updateMany({
      data: {
        status: "PROCESSING",
        firstAttemptAt: new Date(now.getTime() - 25 * 60 * 60_000),
      },
    });
    const provider = socialMock();
    await processAutopost(prisma, provider, { now });
    expect(provider.create).not.toHaveBeenCalled();
    expect(
      await prisma.autopostResult.count({
        where: {
          requiresReconciliation: true,
          error: "IDEMPOTENCY_WINDOW_EXPIRED",
        },
      }),
    ).toBe(2);
  });
  it("does not post a publication that was edited, expired, or taken down after enqueue", async () => {
    const a = await taskFixture();
    await prisma.job.update({
      where: { id: a.job.id },
      data: { status: "UNDER_REVIEW" },
    });
    const provider = socialMock();
    await processAutopost(prisma, provider);
    expect(provider.create).not.toHaveBeenCalled();
    expect((await prisma.autopostJob.findFirstOrThrow()).status).toBe("FAILED");
  });
});
