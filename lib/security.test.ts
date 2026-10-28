import { beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  decrypt,
  encrypt,
  hashPassword,
  verifyPassword,
  webUrl,
} from "./security";
import { validateFile } from "./assets";
import { attribution, attributionFromCookie } from "./attribution";
import { readLimitedBody } from "./http";
beforeAll(() => {
  process.env.AUTH_SECRET = "unit-test-encryption-secret-never-for-production";
});
describe("security boundaries", () => {
  it("uses salted password hashes and refuses malformed or incorrect hashes", async () => {
    const password = "A-strong-password-123!";
    const a = await hashPassword(password);
    const b = await hashPassword(password);
    expect(a).not.toBe(b);
    expect(a).not.toContain(password);
    expect(await verifyPassword(password, a)).toBe(true);
    expect(await verifyPassword("wrong", a)).toBe(false);
    expect(await verifyPassword(password, "scrypt$garbage$garbage")).toBe(
      false,
    );
  });
  it("encrypts outbox payloads and detects tampering", () => {
    const encrypted = encrypt({ token: "private-verification-token" });
    expect(encrypted).not.toContain("private-verification-token");
    expect(decrypt(encrypted)).toEqual({ token: "private-verification-token" });
    const parts = encrypted.split(".");
    parts[2] = `${parts[2][0] === "A" ? "B" : "A"}${parts[2].slice(1)}`;
    expect(() => decrypt(parts.join("."))).toThrow();
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,hi",
    "http://example.com",
    "https://user:pass@example.com",
    "https://localhost",
    "https://127.0.0.1",
    "https://internal.local",
    "https://example.com:8080",
  ])("rejects unsafe application and company URLs", (url) => {
    expect(webUrl.safeParse(url).success).toBe(false);
  });
  it("rejects files with spoofed types, active PDFs, or excessive size", async () => {
    await expect(
      validateFile(
        {
          data: Buffer.from("<svg onload=alert(1)></svg>"),
          mimeType: "image/png",
        },
        "LOGO",
      ),
    ).rejects.toThrow();
    await expect(
      validateFile(
        {
          data: Buffer.from("%PDF-1.7\n/JavaScript\n%%EOF"),
          mimeType: "application/pdf",
        },
        "RESUME",
      ),
    ).rejects.toThrow("konten aktif");
    await expect(
      validateFile(
        { data: Buffer.alloc(5 * 1024 * 1024 + 1), mimeType: "image/png" },
        "PAYMENT",
      ),
    ).rejects.toThrow("5 MB");
    const png = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "red" },
    })
      .png()
      .toBuffer();
    await expect(
      validateFile({ data: png, mimeType: "image/jpeg" }, "LOGO"),
    ).rejects.toThrow();
    expect(
      (await validateFile({ data: png, mimeType: "image/png" }, "LOGO"))
        .mimeType,
    ).toBe("image/png");
  });
  it("limits request bodies even when no content-length header exists", async () => {
    await expect(
      readLimitedBody(
        new Request("https://example.com", {
          method: "POST",
          body: "x".repeat(2049),
        }),
        2048,
      ),
    ).rejects.toThrow("terlalu besar");
  });
  it("retains only allowlisted attribution labels rather than arbitrary PII in UTM values", () => {
    expect(
      attribution({ source: "INSTAGRAM", medium: "social", campaign: "job" }),
    ).toEqual({ source: "instagram", medium: "social", campaign: "job" });
    expect(
      attribution({ source: "person@example.com", campaign: "private-name" }),
    ).toEqual({ source: "other", medium: "", campaign: "other" });
    expect(attributionFromCookie("lb_attribution=%not-json")).toEqual({
      source: "",
      medium: "",
      campaign: "",
    });
  });
});
