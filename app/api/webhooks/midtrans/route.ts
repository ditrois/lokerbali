import { z } from "zod";
import { db } from "@/lib/db";
import { readLimitedBody, requestIdentity } from "@/lib/http";
import { rateLimit } from "@/lib/security";
import {
  gatewayStatusSchema,
  midtransGateway,
  verifyMidtransSignature,
} from "@/lib/payments/midtrans";
import { reconcileGatewayStatus } from "@/lib/payments/service";
export async function POST(request: Request) {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key)
    return Response.json(
      { error: "Layanan belum dikonfigurasi." },
      { status: 503 },
    );
  try {
    await rateLimit(db, "midtrans-webhook", requestIdentity(request), 300);
    const value = gatewayStatusSchema
      .extend({ status_code: z.string(), signature_key: z.string() })
      .parse(JSON.parse(await readLimitedBody(request)));
    if (!verifyMidtransSignature(value, key))
      return Response.json(
        { error: "Signature tidak valid." },
        { status: 401 },
      );
    if (
      !(await db.order.findUnique({
        where: { gatewayOrderId: value.order_id },
        select: { id: true },
      }))
    )
      return Response.json(
        { error: "Order tidak ditemukan." },
        { status: 404 },
      );
    // Read the provider's current state to handle late or reordered notifications safely.
    await reconcileGatewayStatus(
      db,
      await midtransGateway().status(value.order_id),
    );
    return Response.json({ status: "ok" });
  } catch {
    return Response.json(
      { error: "Rekonsiliasi belum selesai. Coba ulang." },
      { status: 503 },
    );
  }
}
