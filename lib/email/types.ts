export type TransactionalEmail =
  | { type: "data_rights"; name: string; confirmationUrl: string }
  | { type: "email_verification"; name: string; verificationUrl: string }
  | { type: "password_reset"; name: string; resetUrl: string }
  | { type: "payment_received"; name: string; jobTitle: string }
  | { type: "payment_approved"; name: string; jobTitle: string }
  | { type: "payment_rejected"; name: string; jobTitle: string; reason: string }
  | { type: "moderation_approved"; name: string; jobTitle: string }
  | {
      type: "moderation_revision";
      name: string;
      jobTitle: string;
      notes: string;
    }
  | {
      type: "moderation_rejected";
      name: string;
      jobTitle: string;
      reason: string;
    }
  | { type: "job_published"; name: string; jobTitle: string; jobUrl: string }
  | { type: "job_expiring"; name: string; jobTitle: string; expiresAt: string }
  | { type: "job_expired"; name: string; jobTitle: string }
  | {
      type: "application_received";
      name: string;
      jobTitle: string;
      applicantName: string;
    }
  | {
      type: "application_submitted";
      name: string;
      jobTitle: string;
      companyName: string;
    };

export type TransactionalEmailType = TransactionalEmail["type"];

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

export type OutboundEmail = RenderedEmail & {
  to: string;
  idempotencyKey?: string;
};

export interface EmailTransport {
  send(message: OutboundEmail): Promise<{ id: string }>;
}

export type DeliveryClaim = "claimed" | "already_sent" | "in_progress";

export interface EmailDeliveryStore {
  claim(input: {
    idempotencyKey: string;
    event: TransactionalEmailType;
    recipient: string;
  }): Promise<DeliveryClaim>;
  markSent(idempotencyKey: string, providerMessageId: string): Promise<void>;
  markFailed(idempotencyKey: string, error: string): Promise<void>;
}
