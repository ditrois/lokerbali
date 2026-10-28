import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { midtransGateway, verifyMidtransSignature } from "./payments/midtrans";
import { parseSocialPost, zernioProvider } from "./social/zernio";
import { createResendTransport } from "./email/resend-adapter";
import { v2 as cloudinary } from "cloudinary";
import { cloudinaryStorage } from "./assets";
describe("provider contracts", () => {
  it("uses authenticated Cloudinary uploads for private files and public uploads only for public media", async () => {
    vi.stubEnv(
      "CLOUDINARY_URL",
      "cloudinary://fake-key:fake-secret@fake-cloud",
    );
    const calls: unknown[] = [];
    const upload = vi
      .spyOn(cloudinary.uploader, "upload_stream")
      .mockImplementation((...args: unknown[]) => {
        calls.push(args[0]);
        return {
          end: () =>
            (args[1] as (error: undefined, result: unknown) => void)(
              undefined,
              {
                public_id: "fake-asset",
                secure_url: "https://res.cloudinary.com/fake-cloud/file",
                resource_type: "image",
              },
            ),
        } as never;
      });
    try {
      const storage = cloudinaryStorage();
      await storage.upload(Buffer.from("fixture"), {
        publicId: "proof",
        mimeType: "image/png",
        public: false,
      });
      await storage.upload(Buffer.from("fixture"), {
        publicId: "social",
        mimeType: "image/png",
        public: true,
      });
      expect(calls).toMatchObject([
        { type: "authenticated", overwrite: false },
        { type: "upload", overwrite: false },
      ]);
    } finally {
      upload.mockRestore();
      vi.unstubAllEnvs();
    }
  });
  it("sends bounded Resend requests with the original idempotency key and without leaking response bodies", async () => {
    const fetcher = vi.fn(async () => Response.json({ id: "email-once" }));
    const transport = createResendTransport({
      apiKey: "re_fake_test",
      from: "test@example.com",
      fetcher,
    });
    await expect(
      transport.send({
        to: "candidate@example.test",
        subject: "Test",
        html: "<p>Test</p>",
        text: "Test",
        idempotencyKey: "event:once",
      }),
    ).resolves.toEqual({ id: "email-once" });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        headers: expect.objectContaining({ "Idempotency-Key": "event:once" }),
      }),
    );
    const failure = createResendTransport({
      apiKey: "re_fake_test",
      from: "test@example.com",
      fetcher: vi.fn(async () =>
        Response.json(
          { error: "private-token candidate@example.test" },
          { status: 500 },
        ),
      ),
    });
    await expect(
      failure.send({
        to: "candidate@example.test",
        subject: "Test",
        html: "",
        text: "Test",
      }),
    ).rejects.toThrow("RESEND_DELIVERY_FAILED");
  });
  it("uses a separate stable Zernio key per logical channel post and parses partial responses", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          post: {
            _id: "post-1",
            status: "partial",
            platforms: [{ accountId: { _id: "account-1" }, status: "failed" }],
          },
        },
        { status: 207 },
      ),
    );
    const provider = zernioProvider({ apiKey: "fake-test-key", fetcher });
    const result = await provider.create({
      platform: "instagram",
      accountId: "account-1",
      content: "Lowongan https://example.com",
      imageUrl: "https://example.com/image.png",
      altText: "Lowongan",
      idempotencyKey: "job:version:channel",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://zernio.com/api/v1/posts",
      expect.objectContaining({
        headers: expect.objectContaining({
          "Idempotency-Key": "job:version:channel",
        }),
      }),
    );
    expect(result).toMatchObject({
      id: "post-1",
      status: "partial",
      results: [{ accountId: "account-1", status: "failed", url: null }],
    });
  });
  it("does not mistake a successful HTTP envelope for a published social post", () => {
    const post = parseSocialPost({
      post: { _id: "post-1", status: "scheduled" },
    });
    expect(post.status).toBe("scheduled");
    expect(post.results).toHaveLength(0);
  });
  it("keeps Threads captions within 500 characters while preserving the application URL", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ post: { _id: "threads-post", status: "scheduled" } }),
    );
    const url = "https://example.com/lowongan/barista-bali";
    await zernioProvider({ apiKey: "fake-test-key", fetcher }).create({
      accountId: "test-only-threads",
      platform: "threads",
      content: `Lowongan ${"Bali ".repeat(200)}\n${url}`,
      imageUrl: "https://example.com/social.png",
      altText: "Lowongan Barista Bali",
      idempotencyKey: "test:threads:once",
    });
    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body)) as {
      content: string;
    };
    expect(body.content.length).toBeLessThanOrEqual(500);
    expect(body.content).toContain("…");
    expect(body.content.endsWith(url)).toBe(true);
  });
  it("does not send TikTok through the generic image adapter without its required controls", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    await expect(
      zernioProvider({ apiKey: "fake-test-key", fetcher }).create({
        accountId: "test-only-tiktok",
        platform: "tiktok",
        content: "Test-only vacancy",
        imageUrl: "https://example.com/social.png",
        altText: "Test-only vacancy",
        idempotencyKey: "test:tiktok:once",
      }),
    ).rejects.toThrow("UNSUPPORTED_IMAGE_PLATFORM");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("redacts provider bodies and credentials on failures", async () => {
    const provider = zernioProvider({
      apiKey: "private-api-key",
      fetcher: vi.fn(async () =>
        Response.json(
          { error: "private-api-key person@example.com" },
          { status: 500 },
        ),
      ),
    });
    await expect(provider.get("post-1")).rejects.toThrow("PROVIDER_HTTP_500");
  });
  it("verifies the Midtrans SHA-512 signature and rejects tampered amounts", () => {
    const key = "fake-server-key";
    const input = {
      order_id: "lb-order",
      status_code: "200",
      gross_amount: "100000.00",
      signature_key: createHash("sha512")
        .update(`lb-order200100000.00${key}`)
        .digest("hex"),
    };
    expect(verifyMidtransSignature(input, key)).toBe(true);
    expect(
      verifyMidtransSignature({ ...input, gross_amount: "1.00" }, key),
    ).toBe(false);
  });
  it("keeps sandbox and production payment hosts explicit and validates redirect hosts", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        token: "token",
        redirect_url: "https://app.sandbox.midtrans.com/snap/token",
      }),
    );
    await midtransGateway({
      serverKey: "fake-server-key",
      production: false,
      fetcher,
    }).create({
      orderId: "order-1",
      amount: 100000,
      email: "candidate@example.test",
      jobTitle: "Barista",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://app.sandbox.midtrans.com/snap/v1/transactions",
      expect.objectContaining({ method: "POST" }),
    );
    await expect(
      midtransGateway({
        serverKey: "fake",
        fetcher: vi.fn(async () =>
          Response.json({
            token: "token",
            redirect_url: "https://evil.example/phish",
          }),
        ),
      }).create({
        orderId: "order-1",
        amount: 1,
        email: "a@example.test",
        jobTitle: "X",
      }),
    ).rejects.toThrow("tidak valid");
  });
});
