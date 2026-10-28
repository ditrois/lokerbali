import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { decrypt, encrypt, logEvent } from "../security";
import { renderTransactionalEmail } from "./templates";
import type { EmailTransport, TransactionalEmail } from "./types";

export async function enqueueEmail(
  tx: Prisma.TransactionClient,
  to: string,
  key: string,
  payload: TransactionalEmail,
) {
  await tx.emailDelivery.createMany({
    data: [
      {
        idempotencyKey: key,
        event: payload.type,
        recipient: to,
        payloadEncrypted: encrypt(payload),
        status: "PENDING",
        attempts: 0,
      },
    ],
    skipDuplicates: true,
  });
}

export async function processEmailOutbox(
  prisma: PrismaClient,
  transport: EmailTransport,
  now = new Date(),
  limit = 20,
) {
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < limit; i++) {
    const lock = randomUUID();
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      UPDATE "EmailDelivery" SET "status" = 'SENDING', "lockToken" = ${lock}, "lockedAt" = ${now},
        "attempts" = "attempts" + 1, "firstAttemptAt" = COALESCE("firstAttemptAt", ${now})
      WHERE "id" = (
        SELECT "id" FROM "EmailDelivery" WHERE "terminalAt" IS NULL AND "payloadEncrypted" IS NOT NULL
        AND (("status" IN ('PENDING', 'FAILED') AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= ${now}))
          OR ("status" = 'SENDING' AND "lockedAt" < ${new Date(now.getTime() - 5 * 60_000)}))
        ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1
      ) RETURNING "id"`;
    if (!rows[0]) break;
    const delivery = await prisma.emailDelivery.findUniqueOrThrow({
      where: { id: rows[0].id },
    });
    const where = { id: delivery.id, lockToken: lock };
    if (
      delivery.attempts > 10 ||
      now.getTime() - delivery.firstAttemptAt!.getTime() >= 23 * 60 * 60_000
    ) {
      await prisma.emailDelivery.updateMany({
        where,
        data: {
          status: "FAILED",
          terminalAt: now,
          lastError: "REQUIRES_OPERATOR_REVIEW",
          lockToken: null,
        },
      });
      failed++;
      continue;
    }
    try {
      const email = decrypt<TransactionalEmail>(delivery.payloadEncrypted!);
      const result = await transport.send({
        to: delivery.recipient,
        ...renderTransactionalEmail(email),
        idempotencyKey: delivery.idempotencyKey,
      });
      await prisma.emailDelivery.updateMany({
        where,
        data: {
          status: "SENT",
          sentAt: now,
          providerMessageId: result.id,
          lastError: null,
          lockToken: null,
          payloadEncrypted: null,
        },
      });
      sent++;
    } catch {
      await prisma.emailDelivery.updateMany({
        where,
        data: {
          status: "FAILED",
          lastError: "PROVIDER_DELIVERY_FAILED",
          lockToken: null,
          nextAttemptAt: new Date(
            now.getTime() +
              Math.min(60 * 60_000, 30_000 * 2 ** delivery.attempts),
          ),
        },
      });
      failed++;
    }
  }
  logEvent("email.outbox.processed", { sent, failed });
  return { sent, failed };
}
