import type { PrismaClient } from "@prisma/client";
import {
  cleanupTemporaryAssets,
  expireAndRemind,
  applyRetention,
  publishScheduled,
} from "./operations";
import { processEmailOutbox } from "./email/outbox";
import { createResendTransport } from "./email/resend-adapter";
import { midtransGateway } from "./payments/midtrans";
import { reconcileGatewayStatus } from "./payments/service";
import { processAutopost } from "./social/worker";
import { zernioProvider } from "./social/zernio";
import { logEvent } from "./security";

export async function runMaintenance(prisma: PrismaClient) {
  const expiry = await expireAndRemind(prisma);
  const scheduled = await publishScheduled(prisma);
  const retention = await applyRetention(prisma);
  const cleanup = await cleanupTemporaryAssets(prisma);
  let reconciled = 0;
  if (process.env.MIDTRANS_SERVER_KEY) {
    const gateway = midtransGateway();
    const orders = await prisma.order.findMany({
      where: {
        gatewayOrderId: { not: null },
        status: { notIn: ["REFUNDED", "CANCELLED", "EXPIRED"] },
      },
      take: 25,
      orderBy: { lastReconciledAt: { sort: "asc", nulls: "first" } },
    });
    for (const order of orders) {
      try {
        await reconcileGatewayStatus(
          prisma,
          await gateway.status(order.gatewayOrderId!),
        );
        reconciled++;
      } catch {
        logEvent("payment.reconciliation.retry", { orderId: order.id });
      } finally {
        await prisma.order.update({
          where: { id: order.id },
          data: { lastReconciledAt: new Date() },
        });
      }
    }
  }
  const autopost = process.env.ZERNIO_API_KEY
    ? await processAutopost(prisma, zernioProvider(), { limit: 2 })
    : { status: "unconfigured" };
  const email =
    process.env.RESEND_API_KEY && process.env.EMAIL_FROM
      ? await processEmailOutbox(
          prisma,
          createResendTransport({
            apiKey: process.env.RESEND_API_KEY,
            from: process.env.EMAIL_FROM,
          }),
        )
      : { status: "unconfigured" };
  return { expiry, scheduled, retention, cleanup, reconciled, autopost, email };
}
