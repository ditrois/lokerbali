import { describe, expect, it, vi } from "vitest";
import { emailFixtures } from "./fixtures";
import { sendTransactionalEmail } from "./service";
import { createResendTransport } from "./resend-adapter";
import { renderTransactionalEmail } from "./templates";
import type {
  DeliveryClaim,
  EmailDeliveryStore,
  EmailTransport,
} from "./types";

function storeWithClaim(claim: DeliveryClaim): EmailDeliveryStore {
  return {
    claim: vi.fn().mockResolvedValue(claim),
    markSent: vi.fn(),
    markFailed: vi.fn(),
  };
}

describe("transactional email templates", () => {
  it("renders every supported event in Indonesian HTML and text", () => {
    expect(emailFixtures).toHaveLength(14);
    for (const fixture of emailFixtures) {
      const rendered = renderTransactionalEmail(fixture);
      expect(rendered.subject.length).toBeGreaterThan(5);
      expect(rendered.html).toContain("Tim LokerBali");
      expect(rendered.text).toContain("Tim LokerBali");
    }
  });

  it("escapes user-controlled HTML", () => {
    const rendered = renderTransactionalEmail({
      type: "job_expired",
      name: "<script>alert(1)</script>",
      jobTitle: "<b>Barista</b>",
    });
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).not.toContain("<b>Barista</b>");
  });
});

describe("transactional email delivery", () => {
  const email = {
    type: "job_expired" as const,
    name: "Made",
    jobTitle: "Barista",
  };

  it("records a successful provider delivery", async () => {
    const store = storeWithClaim("claimed");
    const transport: EmailTransport = {
      send: vi.fn().mockResolvedValue({ id: "email_123" }),
    };
    await expect(
      sendTransactionalEmail({
        to: "made@example.com",
        idempotencyKey: "job:1:expired",
        email,
        store,
        transport,
      }),
    ).resolves.toEqual({ status: "sent", providerMessageId: "email_123" });
    expect(store.markSent).toHaveBeenCalledWith("job:1:expired", "email_123");
  });

  it("does not resend an already delivered event", async () => {
    const store = storeWithClaim("already_sent");
    const transport: EmailTransport = { send: vi.fn() };
    await expect(
      sendTransactionalEmail({
        to: "made@example.com",
        idempotencyKey: "job:1:expired",
        email,
        store,
        transport,
      }),
    ).resolves.toEqual({ status: "duplicate" });
    expect(transport.send).not.toHaveBeenCalled();
  });

  it("records a retryable provider failure", async () => {
    const store = storeWithClaim("claimed");
    const transport: EmailTransport = {
      send: vi.fn().mockRejectedValue(new Error("provider unavailable")),
    };
    await expect(
      sendTransactionalEmail({
        to: "made@example.com",
        idempotencyKey: "job:1:expired",
        email,
        store,
        transport,
      }),
    ).resolves.toEqual({ status: "failed", error: "provider unavailable" });
    expect(store.markFailed).toHaveBeenCalledWith(
      "job:1:expired",
      "provider unavailable",
    );
  });
});

describe("Resend adapter", () => {
  it("maps a rendered message to Resend and returns its ID", async () => {
    const send = vi
      .fn()
      .mockResolvedValue({ data: { id: "resend_123" }, error: null });
    const transport = createResendTransport({
      apiKey: "re_test",
      from: "LokerBali <noreply@example.com>",
      client: { emails: { send } } as never,
    });
    await expect(
      transport.send({
        to: "ayu@example.com",
        subject: "Halo",
        html: "<p>Halo</p>",
        text: "Halo",
      }),
    ).resolves.toEqual({ id: "resend_123" });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "LokerBali <noreply@example.com>",
        to: "ayu@example.com",
      }),
    );
  });

  it("surfaces provider errors for retry tracking", async () => {
    const transport = createResendTransport({
      apiKey: "re_test",
      from: "LokerBali <noreply@example.com>",
      client: {
        emails: {
          send: vi
            .fn()
            .mockResolvedValue({
              data: null,
              error: { message: "rate limited" },
            }),
        },
      } as never,
    });
    await expect(
      transport.send({
        to: "ayu@example.com",
        subject: "Halo",
        html: "<p>Halo</p>",
        text: "Halo",
      }),
    ).rejects.toThrow("rate limited");
  });
});
