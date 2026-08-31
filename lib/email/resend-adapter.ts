import { Resend } from "resend";
import type { EmailTransport, OutboundEmail } from "./types";

type ResendClient = Pick<Resend, "emails">;

export function createResendTransport(options: { apiKey: string; from: string; client?: ResendClient }): EmailTransport {
  if (!options.apiKey) throw new Error("RESEND_API_KEY wajib diisi");
  if (!options.from) throw new Error("EMAIL_FROM wajib diisi");
  const resend = options.client ?? new Resend(options.apiKey);

  return {
    async send(message: OutboundEmail) {
      const { data, error } = await resend.emails.send({ from: options.from, ...message });
      if (error) throw new Error(error.message);
      if (!data?.id) throw new Error("Resend tidak mengembalikan ID email");
      return { id: data.id };
    },
  };
}
