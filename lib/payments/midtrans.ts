import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { DomainError } from "../security";

export const gatewayStatusSchema = z.object({
  order_id: z.string().min(1).max(100),
  transaction_id: z.string().max(100).optional(),
  transaction_status: z.string(),
  fraud_status: z.string().optional(),
  gross_amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
  status_code: z.string().optional(),
});
export type GatewayStatus = z.infer<typeof gatewayStatusSchema>;
export interface PaymentGateway {
  create(input: {
    orderId: string;
    amount: number;
    email: string;
    jobTitle: string;
  }): Promise<{ token: string; url: string }>;
  status(orderId: string): Promise<GatewayStatus>;
  cancel(orderId: string): Promise<GatewayStatus>;
}
export function verifyMidtransSignature(
  input: {
    order_id: string;
    status_code: string;
    gross_amount: string;
    signature_key: string;
  },
  serverKey: string,
) {
  if (!serverKey || !/^[a-f0-9]{128}$/i.test(input.signature_key)) return false;
  const expected = createHash("sha512")
    .update(
      `${input.order_id}${input.status_code}${input.gross_amount}${serverKey}`,
    )
    .digest();
  return timingSafeEqual(expected, Buffer.from(input.signature_key, "hex"));
}
export function midtransGateway(
  options: {
    serverKey?: string;
    production?: boolean;
    fetcher?: typeof fetch;
  } = {},
): PaymentGateway {
  const key = options.serverKey ?? process.env.MIDTRANS_SERVER_KEY;
  if (!key)
    throw new DomainError(
      "Gateway pembayaran belum dikonfigurasi.",
      "CONFIGURATION",
    );
  const production =
    options.production ?? process.env.MIDTRANS_PRODUCTION === "true";
  const fetcher = options.fetcher ?? fetch;
  async function request(
    host: "app" | "api",
    path: string,
    method = "GET",
    body?: unknown,
  ) {
    const response = await fetcher(
      `https://${host}${production ? "" : ".sandbox"}.midtrans.com${path}`,
      {
        method,
        headers: {
          Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );
    if (!response.ok)
      throw new DomainError(
        "Pembayaran sementara tidak tersedia. Silakan periksa status melalui admin.",
        "PROVIDER",
      );
    return (await response.json()) as unknown;
  }
  return {
    async create(input) {
      const response = z
        .object({ token: z.string(), redirect_url: z.url() })
        .parse(
          await request("app", "/snap/v1/transactions", "POST", {
            transaction_details: {
              order_id: input.orderId,
              gross_amount: input.amount,
            },
            customer_details: { email: input.email },
            item_details: [
              {
                id: input.orderId,
                price: input.amount,
                quantity: 1,
                name: input.jobTitle.slice(0, 50),
              },
            ],
            expiry: { unit: "hours", duration: 24 },
          }),
        );
      const url = new URL(response.redirect_url);
      if (url.protocol !== "https:" || !url.hostname.endsWith(".midtrans.com"))
        throw new DomainError("Respons gateway tidak valid.");
      return { token: response.token, url: response.redirect_url };
    },
    async status(orderId) {
      return gatewayStatusSchema.parse(
        await request("api", `/v2/${encodeURIComponent(orderId)}/status`),
      );
    },
    async cancel(orderId) {
      await request(
        "api",
        `/v2/${encodeURIComponent(orderId)}/cancel`,
        "POST",
        {},
      );
      return gatewayStatusSchema.parse(
        await request("api", `/v2/${encodeURIComponent(orderId)}/status`),
      );
    },
  };
}
