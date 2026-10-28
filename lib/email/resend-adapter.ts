import type { Resend } from "resend";
import type { EmailTransport, OutboundEmail } from "./types";

type ResendClient = Pick<Resend, "emails">;

export function createResendTransport(options: {
  apiKey: string;
  from: string;
  client?: ResendClient;
  fetcher?: typeof fetch;
}): EmailTransport {
  if (!options.apiKey) throw new Error("RESEND_API_KEY wajib diisi");
  if (!options.from) throw new Error("EMAIL_FROM wajib diisi");
  return {
    async send(message: OutboundEmail) {
      const { idempotencyKey, ...content } = message;
      if (options.client) {
        const { data, error } = idempotencyKey
          ? await options.client.emails.send(
              { from: options.from, ...content },
              { idempotencyKey },
            )
          : await options.client.emails.send({
              from: options.from,
              ...content,
            });
        if (error) throw new Error(error.message);
        if (!data?.id) throw new Error("Resend tidak mengembalikan ID email");
        return { id: data.id };
      }
      // A bounded request cannot hold a durable claim forever during an outage.
      try {
        const response = await (options.fetcher ?? fetch)(
          "https://api.resend.com/emails",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${options.apiKey}`,
              "Content-Type": "application/json",
              ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
            },
            body: JSON.stringify({ from: options.from, ...content }),
            signal: AbortSignal.timeout(20_000),
            cache: "no-store",
          },
        );
        const data: unknown = await response.json();
        if (
          !response.ok ||
          !data ||
          typeof data !== "object" ||
          !("id" in data) ||
          typeof data.id !== "string"
        )
          throw new Error();
        return { id: data.id };
      } catch {
        throw new Error("RESEND_DELIVERY_FAILED");
      }
    },
  };
}
