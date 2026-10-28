import { describe, expect, it, vi } from "vitest";
import { testDatabase } from "./harness";
import { actors, testRefundPolicyHash } from "./fixtures";
import { checkout, publishJob, reviewJob } from "../../lib/marketplace";
import {
  createGatewayInvoice,
  enableManualFallback,
  reconcileGatewayStatus,
} from "../../lib/payments/service";
import type {
  GatewayStatus,
  PaymentGateway,
} from "../../lib/payments/midtrans";
const { prisma } = testDatabase();
async function fixture() {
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
    data: { gatewayOrderId: `lb-${order.id}` },
  });
  return {
    ...a,
    order,
    status: {
      order_id: `lb-${order.id}`,
      transaction_id: "transaction-1",
      transaction_status: "settlement",
      gross_amount: "100000.00",
    } satisfies GatewayStatus,
  };
}
describe("payment gateway reconciliation", () => {
  it("processes a repeated paid notification once and never publishes before moderation", async () => {
    const a = await fixture();
    await Promise.all([
      reconcileGatewayStatus(prisma, a.status),
      reconcileGatewayStatus(prisma, a.status),
    ]);
    expect(await prisma.payment.count()).toBe(1);
    expect(await prisma.webhookReceipt.count()).toBe(1);
    expect((await prisma.order.findFirstOrThrow()).status).toBe("PAID");
    expect((await prisma.job.findFirstOrThrow()).status).toBe("UNDER_REVIEW");
    await expect(publishJob(prisma, a.admin.id, a.job.id)).rejects.toThrow();
    expect(
      await prisma.emailDelivery.count({
        where: { event: "payment_approved" },
      }),
    ).toBe(1);
  });
  it("rejects amount mismatch and fraud challenge, and ignores stale downgrades after settlement", async () => {
    const a = await fixture();
    await expect(
      reconcileGatewayStatus(prisma, { ...a.status, gross_amount: "1.00" }),
    ).rejects.toThrow("tidak cocok");
    await reconcileGatewayStatus(prisma, {
      ...a.status,
      transaction_status: "capture",
      fraud_status: "challenge",
    });
    expect((await prisma.order.findFirstOrThrow()).status).toBe("PENDING");
    await reconcileGatewayStatus(prisma, a.status);
    await reconcileGatewayStatus(prisma, {
      ...a.status,
      transaction_status: "pending",
    });
    expect((await prisma.order.findFirstOrThrow()).status).toBe("PAID");
  });
  it("maps expiry/failure and withdraws refunded jobs without accepting a late paid replay", async () => {
    const a = await fixture();
    await reconcileGatewayStatus(prisma, {
      ...a.status,
      transaction_status: "expire",
    });
    expect((await prisma.order.findFirstOrThrow()).status).toBe("EXPIRED");
    await reconcileGatewayStatus(prisma, a.status);
    await reviewJob(prisma, a.admin.id, a.job.id, "APPROVE", "", 0);
    await publishJob(prisma, a.admin.id, a.job.id);
    await reconcileGatewayStatus(prisma, {
      ...a.status,
      transaction_status: "refund",
    });
    await reconcileGatewayStatus(prisma, a.status);
    expect((await prisma.order.findFirstOrThrow()).status).toBe("REFUNDED");
    expect((await prisma.job.findFirstOrThrow()).status).toBe("EXPIRED");
    expect((await prisma.payment.findFirstOrThrow()).status).toBe("REFUNDED");
  });
  it("reserves one gateway invoice across concurrent requests and locks ambiguous creates", async () => {
    const a = await actors(prisma);
    const order = await checkout(
      prisma,
      a.employer.id,
      a.job.id,
      a.plan.id,
      testRefundPolicyHash,
    );
    const gateway: PaymentGateway = {
      create: vi.fn(async () => ({
        token: "test-token",
        url: "https://app.sandbox.midtrans.com/test",
      })),
      status: vi.fn(),
      cancel: vi.fn(),
    };
    const results = await Promise.allSettled([
      createGatewayInvoice(prisma, a.employer.id, order.id, gateway),
      createGatewayInvoice(prisma, a.employer.id, order.id, gateway),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    expect(gateway.create).toHaveBeenCalledTimes(1);
    expect(
      await createGatewayInvoice(prisma, a.employer.id, order.id, gateway),
    ).toContain("midtrans.com");
    expect(gateway.create).toHaveBeenCalledTimes(1);
  });
  it("enables manual fallback only after authoritative cancellation, and blocks it after payment", async () => {
    const a = await fixture();
    const gateway: PaymentGateway = {
      create: vi.fn(),
      status: vi.fn(async () => ({
        ...a.status,
        transaction_status: "pending",
      })),
      cancel: vi.fn(async () => ({
        ...a.status,
        transaction_status: "cancel",
      })),
    };
    await enableManualFallback(prisma, a.admin.id, a.order.id, gateway);
    expect((await prisma.order.findFirstOrThrow()).manualFallbackEnabled).toBe(
      true,
    );
    expect(gateway.cancel).toHaveBeenCalledTimes(1);
    await reconcileGatewayStatus(prisma, a.status);
    await expect(
      enableManualFallback(prisma, a.admin.id, a.order.id, {
        ...gateway,
        status: vi.fn(async () => a.status),
      }),
    ).rejects.toThrow("belum mengonfirmasi");
  });
});
