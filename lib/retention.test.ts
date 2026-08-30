import { describe, expect, it } from "vitest";
import { retentionRules, runRetentionJob, type RetentionEntity, type RetentionRepository, type RetentionResult } from "./retention";

class MemoryRepository implements RetentionRepository {
  processed = new Set<string>();
  cutoffs = new Map<RetentionEntity, Date>();
  audits: Array<{ entity: RetentionEntity; entityId: string; result: RetentionResult }> = [];

  async findExpired(entity: RetentionEntity, cutoff: Date) { this.cutoffs.set(entity, cutoff); return [`${entity}-1`]; }
  async apply(entity: RetentionEntity, id: string, action: "DELETE" | "ANONYMIZE"): Promise<RetentionResult> {
    const key = `${entity}:${id}`;
    if (this.processed.has(key)) return "already_processed";
    this.processed.add(key);
    return action === "DELETE" ? "deleted" : "anonymized";
  }
  async audit(event: { entity: RetentionEntity; entityId: string; result: RetentionResult }) { this.audits.push(event); }
}

describe("data retention", () => {
  it("applies every configured rule and records an audit event", async () => {
    const repository = new MemoryRepository();
    const runAt = new Date("2026-08-30T00:00:00.000Z");
    const summary = await runRetentionJob(repository, runAt);
    expect(repository.cutoffs.size).toBe(retentionRules.length);
    expect(repository.audits).toHaveLength(retentionRules.length);
    expect(summary).toEqual({ deleted: 1, anonymized: 4, alreadyProcessed: 0 });
    expect(repository.cutoffs.get("CLOSED_ACCOUNT")?.toISOString()).toBe("2026-07-31T00:00:00.000Z");
  });

  it("is safe to run repeatedly", async () => {
    const repository = new MemoryRepository();
    await runRetentionJob(repository);
    const secondRun = await runRetentionJob(repository);
    expect(secondRun.alreadyProcessed).toBe(retentionRules.length);
    expect(secondRun.deleted + secondRun.anonymized).toBe(0);
  });
});
