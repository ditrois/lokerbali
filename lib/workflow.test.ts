import { describe, expect, it } from "vitest";
import { autopostIdempotencyKey, canPublish, canTransition } from "./workflow";

describe("job workflow", () => {
  it("requires payment and moderation before publication", () => {
    expect(canPublish("SCHEDULED", "PAID", true)).toBe(true);
    expect(canPublish("SCHEDULED", "PENDING", true)).toBe(false);
    expect(canPublish("UNDER_REVIEW", "PAID", true)).toBe(false);
  });
  it("rejects unsafe state jumps", () => {
    expect(canTransition("DRAFT", "PUBLISHED")).toBe(false);
    expect(canTransition("UNDER_REVIEW", "SCHEDULED")).toBe(true);
    expect(canTransition("PUBLISHED", "EXPIRED")).toBe(true);
  });
  it("creates stable per-channel idempotency keys", () => {
    expect(autopostIdempotencyKey("job_1", 2, "instagram")).toBe("job_1:2:instagram");
  });
});
