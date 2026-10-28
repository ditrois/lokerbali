import { describe, expect, it } from "vitest";
import { parseSeedInput, SeedConfigurationError } from "./seed-data";

describe("seed configuration", () => {
  it("requires explicit configuration for commercial plans, channels, and admins", () => {
    expect(parseSeedInput()).toEqual({ plans: [], channels: [], adminEmail: undefined });
    expect(parseSeedInput({
      plans: [{ name: "Configured plan", price: 100000, durationDays: 30 }],
      channels: [{ key: "instagram", name: "Instagram" }],
    })).toMatchObject({ plans: [{ active: false }], channels: [{ active: false }] });
  });

  it("normalizes admin emails and trims configured names", () => {
    expect(parseSeedInput({ plans: [{ name: " Standard ", price: 100000, durationDays: 30 }] }, " Admin@Example.com "))
      .toMatchObject({ adminEmail: "admin@example.com", plans: [{ name: "Standard" }] });
  });

  it.each([
    { plans: [{ name: "Plan", price: -1, durationDays: 30 }] },
    { plans: [{ name: "Plan", price: 2147483648, durationDays: 30 }] },
    { plans: [{ name: "Plan", price: 100000, durationDays: 0 }] },
    { plans: [{ name: "Plan", price: 100000.5, durationDays: 30 }] },
    { channels: [{ key: "Instagram/invalid", name: "Instagram" }] },
    { channels: [{ key: "instagram", name: "Instagram", active: "false" }] },
    { channels: [{ key: "instagram", name: "Instagram" }, { key: "instagram", name: "Duplicate" }] },
    { plans: [{ name: "Plan", price: 1, durationDays: 1 }, { name: " plan ", price: 2, durationDays: 1 }] },
    { unexpected: "sensitive-configuration" },
    null,
  ])("rejects invalid or ambiguous configuration without exposing input", (config) => {
    expect(() => parseSeedInput(config)).toThrow(SeedConfigurationError);
    expect(() => parseSeedInput(config)).not.toThrow("sensitive-configuration");
  });

  it.each(["", "not-an-email", "private-address"])("rejects invalid admin emails", (email) => {
    expect(() => parseSeedInput({}, email)).toThrow("SEED_ADMIN_EMAIL must be a valid email address or omitted.");
  });
});
