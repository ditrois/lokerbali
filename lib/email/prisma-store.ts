import { Prisma, type PrismaClient } from "@prisma/client";
import type { EmailDeliveryStore } from "./types";

type EmailDeliveryClient = Pick<PrismaClient, "emailDelivery">;

export function createPrismaEmailDeliveryStore(
  prisma: EmailDeliveryClient,
): EmailDeliveryStore {
  return {
    async claim(input) {
      const existing = await prisma.emailDelivery.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing?.status === "SENT") return "already_sent";
      if (existing?.status === "SENDING") return "in_progress";

      if (existing?.status === "FAILED") {
        const reclaimed = await prisma.emailDelivery.updateMany({
          where: { idempotencyKey: input.idempotencyKey, status: "FAILED" },
          data: {
            status: "SENDING",
            attempts: { increment: 1 },
            lastError: null,
            nextAttemptAt: null,
          },
        });
        return reclaimed.count === 1 ? "claimed" : "in_progress";
      }

      try {
        await prisma.emailDelivery.create({
          data: { ...input, status: "SENDING" },
        });
        return "claimed";
      } catch (cause) {
        if (
          cause instanceof Prisma.PrismaClientKnownRequestError &&
          cause.code === "P2002"
        )
          return "in_progress";
        throw cause;
      }
    },
    async markSent(idempotencyKey, providerMessageId) {
      await prisma.emailDelivery.update({
        where: { idempotencyKey },
        data: {
          status: "SENT",
          providerMessageId,
          sentAt: new Date(),
          lastError: null,
          nextAttemptAt: null,
        },
      });
    },
    async markFailed(idempotencyKey, error) {
      await prisma.emailDelivery.update({
        where: { idempotencyKey },
        data: {
          status: "FAILED",
          lastError: error.slice(0, 1_000),
          nextAttemptAt: new Date(Date.now() + 5 * 60 * 1_000),
        },
      });
    },
  };
}
