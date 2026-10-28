import { renderTransactionalEmail } from "./templates";
import type {
  EmailDeliveryStore,
  EmailTransport,
  TransactionalEmail,
} from "./types";

export type DeliveryResult =
  | { status: "sent"; providerMessageId: string }
  | { status: "duplicate" }
  | { status: "in_progress" }
  | { status: "failed"; error: string };

export async function sendTransactionalEmail(input: {
  to: string;
  idempotencyKey: string;
  email: TransactionalEmail;
  store: EmailDeliveryStore;
  transport: EmailTransport;
}): Promise<DeliveryResult> {
  const claim = await input.store.claim({
    idempotencyKey: input.idempotencyKey,
    event: input.email.type,
    recipient: input.to,
  });

  if (claim === "already_sent") return { status: "duplicate" };
  if (claim === "in_progress") return { status: "in_progress" };

  try {
    const result = await input.transport.send({
      to: input.to,
      idempotencyKey: input.idempotencyKey,
      ...renderTransactionalEmail(input.email),
    });
    await input.store.markSent(input.idempotencyKey, result.id);
    return { status: "sent", providerMessageId: result.id };
  } catch (cause) {
    const error =
      cause instanceof Error ? cause.message : "Pengiriman email gagal";
    await input.store.markFailed(input.idempotencyKey, error);
    return { status: "failed", error };
  }
}
