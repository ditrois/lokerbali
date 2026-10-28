import type { PrismaClient } from "@prisma/client";
import { audit } from "../marketplace";
import { enqueueEmail } from "../email/outbox";
import { recordMetric } from "../metrics";
import { DomainError, requireActor, tokenHash, transaction } from "../security";
import type { GatewayStatus, PaymentGateway } from "./midtrans";

export async function createGatewayInvoice(
  prisma: PrismaClient,
  actorId: string,
  orderId: string,
  gateway: PaymentGateway,
) {
  const reservation = await transaction(prisma, async (tx) => {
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
    if (
      order.status !== "PENDING" ||
      !order.invoiceExpiresAt ||
      order.invoiceExpiresAt <= new Date() ||
      order.payments.some(
        (p) => p.status === "PENDING" && p.provider === "MANUAL",
      )
    )
      throw new DomainError("Order tidak dapat menerima invoice baru.");
    if (order.gatewayUrl) return { order, existing: true };
    if (order.gatewayOrderId)
      throw new DomainError(
        "Invoice sedang diproses. Minta admin memeriksa status sebelum mencoba kembali.",
      );
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        gatewayOrderId: `lb-${orderId}`,
        gatewayStatus: "CREATING",
        manualFallbackEnabled: false,
      },
    });
    return { order: { ...order, ...updated }, existing: false };
  });
  if (reservation.existing) return reservation.order.gatewayUrl!;
  try {
    const invoice = await gateway.create({
      orderId: reservation.order.gatewayOrderId!,
      amount: reservation.order.priceSnapshot,
      email: reservation.order.employer.user.email,
      jobTitle: reservation.order.job.title,
    });
    await prisma.order.updateMany({
      where: { id: orderId, status: "PENDING", gatewayStatus: "CREATING" },
      data: {
        gatewayToken: invoice.token,
        gatewayUrl: invoice.url,
        gatewayStatus: "pending",
      },
    });
    return invoice.url;
  } catch (error) {
    await prisma.order.updateMany({
      where: { id: orderId, status: "PENDING", gatewayStatus: "CREATING" },
      data: { gatewayStatus: "UNKNOWN" },
    });
    throw error;
  }
}

/** Only authoritative status reads enter here, never an unsigned client-supplied status. */
export async function reconcileGatewayStatus(
  prisma: PrismaClient,
  input: GatewayStatus,
) {
  return transaction(prisma, async (tx) => {
    const order = await tx.order.findUnique({
      where: { gatewayOrderId: input.order_id },
      include: {
        job: true,
        payments: true,
        employer: { include: { user: true } },
      },
    });
    if (!order || Number(input.gross_amount) !== order.priceSnapshot)
      throw new DomainError("Jumlah atau identitas pembayaran tidak cocok.");
    const fingerprint = tokenHash(
      JSON.stringify([
        input.order_id,
        input.transaction_id,
        input.transaction_status,
        input.fraud_status,
        input.gross_amount,
      ]),
    );
    const receipt = await tx.webhookReceipt.createMany({
      data: [{ key: `midtrans:${fingerprint}`, provider: "MIDTRANS" }],
      skipDuplicates: true,
    });
    if (!receipt.count) return;
    const paid =
      input.transaction_status === "settlement" ||
      (input.transaction_status === "capture" &&
        input.fraud_status === "accept");
    const refunded = ["refund", "partial_refund"].includes(
      input.transaction_status,
    );
    const failed = ["deny", "cancel", "expire", "failure"].includes(
      input.transaction_status,
    );
    const reference = `midtrans:${input.transaction_id ?? input.order_id}`;
    const existing = order.payments.find(
      (p) => p.providerReference === reference,
    );
    if (
      existing?.status === "REFUNDED" ||
      (existing?.status === "PAID" && !refunded)
    )
      return; // Ignore out-of-order downgrades.
    const payment = await tx.payment.upsert({
      where: { providerReference: reference },
      create: {
        providerReference: reference,
        provider: "MIDTRANS",
        orderId: order.id,
        status: refunded
          ? "REFUNDED"
          : paid
            ? "PAID"
            : failed
              ? "REJECTED"
              : "PENDING",
        verifiedAt: paid || refunded ? new Date() : null,
      },
      update: {
        status: refunded
          ? "REFUNDED"
          : paid
            ? "PAID"
            : failed
              ? "REJECTED"
              : "PENDING",
        verifiedAt: paid || refunded ? new Date() : null,
      },
    });
    const otherPaid = order.payments.some(
      (p) => p.id !== payment.id && p.status === "PAID",
    );
    const newlyPaid =
      paid && order.status !== "PAID" && order.status !== "REFUNDED";
    if (newlyPaid) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "PAID",
          gatewayStatus: input.transaction_status,
          completedAt: new Date(),
        },
      });
      if (["AWAITING_PAYMENT", "DRAFT"].includes(order.job.status))
        await tx.job.update({
          where: { id: order.jobId },
          data: { status: "UNDER_REVIEW" },
        });
      await enqueueEmail(
        tx,
        order.employer.user.email,
        `gateway:${order.id}:paid`,
        {
          type: "payment_approved",
          name: order.employer.user.name,
          jobTitle: order.job.title,
        },
      );
      await recordMetric(tx, "payment");
    } else if (refunded && !otherPaid) {
      await tx.order.update({
        where: { id: order.id },
        data: { status: "REFUNDED", gatewayStatus: input.transaction_status },
      });
      await tx.job.update({
        where: { id: order.jobId },
        data: { status: "EXPIRED", approvedRevision: null },
      });
    } else if (
      failed &&
      !otherPaid &&
      order.status !== "PAID" &&
      !order.manualFallbackEnabled
    ) {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status:
            input.transaction_status === "expire" ? "EXPIRED" : "CANCELLED",
          gatewayStatus: input.transaction_status,
        },
      });
    } else
      await tx.order.update({
        where: { id: order.id },
        data: { gatewayStatus: input.transaction_status },
      });
    await audit(
      tx,
      null,
      `GATEWAY_${input.transaction_status.toUpperCase()}`,
      "Order",
      order.id,
    );
  });
}

export async function enableManualFallback(
  prisma: PrismaClient,
  adminId: string,
  orderId: string,
  gateway: PaymentGateway,
) {
  await requireActor(prisma, adminId, "ADMIN");
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
  });
  if (!order.gatewayOrderId)
    throw new DomainError("Order tidak menggunakan gateway.");
  let status = await gateway.status(order.gatewayOrderId);
  if (status.transaction_status === "pending")
    status = await gateway.cancel(order.gatewayOrderId);
  if (
    !["cancel", "expire", "deny", "failure"].includes(status.transaction_status)
  )
    throw new DomainError(
      "Gateway belum mengonfirmasi pembatalan. Pembayaran manual tetap dikunci.",
    );
  await reconcileGatewayStatus(prisma, status);
  await transaction(prisma, async (tx) => {
    await requireActor(tx, adminId, "ADMIN");
    const current = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true },
    });
    if (
      current.payments.some(
        (p) => p.status === "PAID" || p.status === "REFUNDED",
      )
    )
      throw new DomainError("Order telah dibayar atau direfund.");
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: "PENDING",
        manualFallbackEnabled: true,
        invoiceExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
      },
    });
    await audit(
      tx,
      adminId,
      "MANUAL_PAYMENT_FALLBACK_ENABLED",
      "Order",
      orderId,
    );
  });
}
