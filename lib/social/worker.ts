import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { MediaStorage } from "../assets";
import { audit, publicJobWhere } from "../marketplace";
import { recordMetric } from "../metrics";
import { DomainError, logEvent, requireActor, transaction } from "../security";
import { ensureSocialAssets, publicationSnapshot } from "./media";
import {
  SocialProviderError,
  type SocialProvider,
  type SocialPost,
} from "./zernio";

const leaseMs = 10 * 60_000;
export async function processAutopost(
  prisma: PrismaClient,
  provider: SocialProvider,
  options: { now?: Date; limit?: number; storage?: MediaStorage } = {},
) {
  const now = options.now ?? new Date();
  let claimed = 0;
  let succeeded = 0;
  for (let i = 0; i < (options.limit ?? 5); i++) {
    const token = randomUUID();
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      UPDATE "AutopostJob" SET "status" = 'PROCESSING', "lockToken" = ${token}, "lockedAt" = ${now},
        "leaseExpiresAt" = ${new Date(now.getTime() + leaseMs)}, "attempts" = "attempts" + 1
      WHERE "id" = (SELECT "id" FROM "AutopostJob" WHERE "finishedAt" IS NULL AND
        (("status" IN ('PENDING','FAILED','PARTIAL') AND "availableAt" <= ${now}) OR
         ("status" = 'PROCESSING' AND "leaseExpiresAt" < ${now}))
        ORDER BY "availableAt" FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING "id"`;
    if (!rows[0]) break;
    claimed++;
    const task = await prisma.autopostJob.findUniqueOrThrow({
      where: { id: rows[0].id },
      include: { results: true },
    });
    const owned = { id: task.id, lockToken: token };
    try {
      const job = await prisma.job.findFirst({
        where: {
          id: task.jobId,
          publicationVersion: task.publicationVersion,
          ...publicJobWhere(now),
        },
      });
      if (!job) {
        await prisma.autopostResult.updateMany({
          where: { autopostJobId: task.id, status: { not: "SUCCEEDED" } },
          data: {
            status: "FAILED",
            error: "PUBLICATION_NO_LONGER_ACTIVE",
            requiresReconciliation: true,
          },
        });
        await prisma.autopostJob.updateMany({
          where: owned,
          data: { status: "FAILED", finishedAt: now, lockToken: null },
        });
        continue;
      }
      if (!task.results.length) {
        await prisma.autopostJob.updateMany({
          where: owned,
          data: { status: "SUCCEEDED", finishedAt: now, lockToken: null },
        });
        logEvent("autopost.skipped", {
          taskId: task.id,
          reason: "NO_ACTIVE_CHANNELS",
        });
        continue;
      }
      const media = await ensureSocialAssets(
        prisma,
        task.jobId,
        task.publicationVersion,
        publicationSnapshot.parse(task.snapshot),
        options.storage,
      );
      const image = media.find((m) => m.variant === "square")!;
      for (const result of task.results) {
        if (
          result.status === "SUCCEEDED" ||
          result.requiresReconciliation ||
          (result.nextAttemptAt && result.nextAttemptAt > now)
        )
          continue;
        const heartbeat = await prisma.autopostJob.updateMany({
          where: owned,
          data: { leaseExpiresAt: new Date(now.getTime() + leaseMs) },
        });
        if (!heartbeat.count) break;
        const active = await prisma.job.findFirst({
          where: {
            id: task.jobId,
            publicationVersion: task.publicationVersion,
            ...publicJobWhere(now),
          },
        });
        const channel = await prisma.socialChannel.findFirst({
          where: {
            id: result.channelId,
            active: true,
            verifiedAt: { not: null },
            accountId: result.accountIdSnapshot,
          },
        });
        if (!active || !channel) {
          await prisma.autopostResult.updateMany({
            where: { id: result.id, autopostJob: { lockToken: token } },
            data: {
              status: "FAILED",
              requiresReconciliation: true,
              error: "CHANNEL_OR_PUBLICATION_DISABLED",
            },
          });
          continue;
        }
        // Never issue an unknown-outcome create after the provider's 24-hour dedup window.
        if (
          !result.externalPostId &&
          result.firstAttemptAt &&
          now.getTime() - result.firstAttemptAt.getTime() >= 23 * 60 * 60_000
        ) {
          await prisma.autopostResult.updateMany({
            where: { id: result.id, autopostJob: { lockToken: token } },
            data: {
              status: "FAILED",
              requiresReconciliation: true,
              error: "IDEMPOTENCY_WINDOW_EXPIRED",
            },
          });
          continue;
        }
        await prisma.autopostResult.updateMany({
          where: { id: result.id, autopostJob: { lockToken: token } },
          data: {
            status: "PROCESSING",
            attempts: { increment: 1 },
            lastAttemptAt: now,
            firstAttemptAt: result.firstAttemptAt ?? now,
          },
        });
        let response: SocialPost | undefined;
        try {
          if (result.externalPostId) {
            response = await provider.get(result.externalPostId);
            const target = response.results.find(
              (p) => p.accountId === result.accountIdSnapshot,
            );
            if (target?.status === "failed")
              response = await provider.retry(
                result.externalPostId,
                `retry:${result.id}:${result.attempts + 1}`,
              );
          } else {
            response = await provider.create({
              accountId: result.accountIdSnapshot!,
              platform: result.platformSnapshot!,
              content: result.captionSnapshot!,
              imageUrl: image.url,
              altText: image.altText,
              idempotencyKey: `lokerbali:${result.id}`,
            });
          }
          const target = response.results.find(
            (p) => p.accountId === result.accountIdSnapshot,
          );
          const success = target?.status === "published";
          const failure = ["failed", "cancelled"].includes(
            target?.status ?? response.status,
          );
          await transaction(prisma, async (tx) => {
            const saved = await tx.autopostResult.updateMany({
              where: {
                id: result.id,
                status: { not: "SUCCEEDED" },
                autopostJob: { lockToken: token },
              },
              data: {
                externalPostId: response!.id,
                externalUrl: target?.url,
                status: success
                  ? "SUCCEEDED"
                  : failure
                    ? "FAILED"
                    : "PROCESSING",
                providerState: target?.status ?? response!.status,
                error: failure ? "PROVIDER_POST_FAILED" : null,
                requiresReconciliation: failure && result.attempts >= 5,
                nextAttemptAt: new Date(
                  now.getTime() +
                    Math.min(60 * 60_000, 60_000 * 2 ** result.attempts),
                ),
              },
            });
            if (saved.count && success) {
              await recordMetric(tx, "autopost", {}, now);
              succeeded++;
            }
          });
        } catch (cause) {
          await prisma.autopostResult.updateMany({
            where: { id: result.id, autopostJob: { lockToken: token } },
            data: {
              status: "FAILED",
              error:
                cause instanceof SocialProviderError
                  ? cause.code
                  : "PROVIDER_REQUEST_FAILED",
              externalPostId: response?.id ?? result.externalPostId,
              requiresReconciliation: result.attempts >= 5,
              nextAttemptAt: new Date(
                now.getTime() +
                  (cause instanceof SocialProviderError
                    ? cause.retryAfterSeconds * 1000
                    : 60_000 * 2 ** result.attempts),
              ),
            },
          });
        }
      }
      const results = await prisma.autopostResult.findMany({
        where: { autopostJobId: task.id },
      });
      const done = results.every((r) => r.status === "SUCCEEDED");
      const retryable = results.filter(
        (r) => r.status !== "SUCCEEDED" && !r.requiresReconciliation,
      );
      await prisma.autopostJob.updateMany({
        where: owned,
        data: {
          status: done
            ? "SUCCEEDED"
            : results.some((r) => r.status === "SUCCEEDED")
              ? "PARTIAL"
              : "FAILED",
          finishedAt: done || !retryable.length ? now : null,
          lockToken: null,
          availableAt: retryable.length
            ? new Date(
                Math.max(
                  now.getTime() + 30_000,
                  Math.min(
                    ...retryable.map(
                      (r) =>
                        r.nextAttemptAt?.getTime() ?? now.getTime() + 60_000,
                    ),
                  ),
                ),
              )
            : now,
        },
      });
    } catch {
      await prisma.autopostJob.updateMany({
        where: owned,
        data: {
          status: "FAILED",
          lockToken: null,
          availableAt: new Date(now.getTime() + 5 * 60_000),
          finishedAt: task.attempts >= 10 ? now : null,
        },
      });
    }
  }
  logEvent("autopost.worker.processed", { claimed, succeeded });
  return { claimed, succeeded };
}

export async function retryAutopost(
  prisma: PrismaClient,
  adminId: string,
  taskId: string,
) {
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const task = await tx.autopostJob.findUniqueOrThrow({
      where: { id: taskId },
    });
    if (
      task.lockToken &&
      task.leaseExpiresAt &&
      task.leaseExpiresAt > new Date()
    )
      throw new DomainError("Proses masih berjalan.");
    const eligible = await tx.autopostResult.updateMany({
      where: {
        autopostJobId: taskId,
        status: { in: ["FAILED", "PENDING", "PROCESSING"] },
        OR: [
          { externalPostId: { not: null } },
          { firstAttemptAt: null },
          { firstAttemptAt: { gt: new Date(Date.now() - 23 * 60 * 60_000) } },
        ],
      },
      data: {
        requiresReconciliation: false,
        nextAttemptAt: new Date(),
        error: null,
      },
    });
    if (!eligible.count)
      throw new DomainError(
        "Tidak ada kanal yang aman untuk retry. Periksa hasil provider terlebih dahulu.",
      );
    await tx.autopostJob.update({
      where: { id: taskId },
      data: {
        status: "PENDING",
        finishedAt: null,
        availableAt: new Date(),
        lockToken: null,
      },
    });
    await audit(tx, adminId, "AUTOPOST_RETRY_REQUESTED", "AutopostJob", taskId);
  });
}

export async function reconcileSocialResult(
  prisma: PrismaClient,
  adminId: string,
  resultId: string,
  postId: string,
  provider: SocialProvider,
) {
  await requireActor(prisma, adminId, "ADMIN");
  if (!/^[a-zA-Z0-9_-]{1,200}$/.test(postId))
    throw new DomainError("ID post tidak valid.");
  const post = await provider.get(postId);
  return transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const result = await tx.autopostResult.findUniqueOrThrow({
      where: { id: resultId },
      include: { autopostJob: true },
    });
    if (
      result.autopostJob.lockToken &&
      result.autopostJob.leaseExpiresAt &&
      result.autopostJob.leaseExpiresAt > new Date()
    )
      throw new DomainError("Worker masih memproses hasil ini.");
    if (result.externalPostId && result.externalPostId !== post.id)
      throw new DomainError(
        "Hasil sudah terhubung ke post provider yang berbeda.",
      );
    const target = post.results.find(
      (p) => p.accountId === result.accountIdSnapshot,
    );
    const expectedUrl = result.captionSnapshot?.match(/https:\/\/\S+/)?.[0];
    if (
      !target ||
      !expectedUrl ||
      !post.content?.includes(expectedUrl) ||
      !post.content.includes(result.captionSnapshot!.split("\n")[0])
    )
      throw new DomainError(
        "Akun atau isi post provider tidak cocok dengan snapshot publikasi.",
      );
    const changed = await tx.autopostResult.updateMany({
      where: { id: resultId, status: { not: "SUCCEEDED" } },
      data: {
        externalPostId: post.id,
        externalUrl: target.url,
        providerState: target.status,
        status:
          target.status === "published"
            ? "SUCCEEDED"
            : target.status === "failed"
              ? "FAILED"
              : "PROCESSING",
        requiresReconciliation: false,
        error: null,
        nextAttemptAt: new Date(),
      },
    });
    if (changed.count && target.status === "published")
      await recordMetric(tx, "autopost");
    await tx.autopostJob.update({
      where: { id: result.autopostJobId },
      data: {
        status: "PENDING",
        availableAt: new Date(),
        finishedAt: null,
        lockToken: null,
      },
    });
    await audit(
      tx,
      adminId,
      "AUTOPOST_RESULT_RECONCILED",
      "AutopostResult",
      resultId,
      { providerPostId: post.id },
    );
  });
}
