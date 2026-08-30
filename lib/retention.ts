export type RetentionEntity = "APPLICATION" | "PAYMENT_EVIDENCE" | "AUDIT_LOG" | "CLOSED_ACCOUNT" | "CONSENT_RECORD";

export type RetentionRule = {
  entity: RetentionEntity;
  label: string;
  retentionDays: number;
  action: "DELETE" | "ANONYMIZE";
  description: string;
};

export const retentionRules: readonly RetentionRule[] = [
  { entity: "APPLICATION", label: "Lamaran kandidat", retentionDays: 730, action: "ANONYMIZE", description: "maksimum 2 tahun setelah aktivitas terakhir, lalu dianonimkan kecuali ada sengketa aktif." },
  { entity: "PAYMENT_EVIDENCE", label: "Bukti pembayaran", retentionDays: 1825, action: "DELETE", description: "maksimum 5 tahun setelah order selesai, atau lebih lama bila diwajibkan hukum." },
  { entity: "AUDIT_LOG", label: "Audit log", retentionDays: 1825, action: "ANONYMIZE", description: "5 tahun; payload sensitif tidak boleh disimpan dan identitas dapat dianonimkan." },
  { entity: "CLOSED_ACCOUNT", label: "Akun yang ditutup", retentionDays: 30, action: "ANONYMIZE", description: "30 hari setelah penutupan, setelah kewajiban dan sengketa diselesaikan." },
  { entity: "CONSENT_RECORD", label: "Catatan persetujuan", retentionDays: 1825, action: "ANONYMIZE", description: "5 tahun untuk membuktikan tujuan dan versi persetujuan tanpa mempertahankan isi lamaran." },
] as const;

export type RetentionResult = "deleted" | "anonymized" | "already_processed";

export interface RetentionRepository {
  findExpired(entity: RetentionEntity, cutoff: Date): Promise<string[]>;
  apply(entity: RetentionEntity, id: string, action: RetentionRule["action"]): Promise<RetentionResult>;
  audit(event: { action: "DATA_RETENTION_APPLIED"; entity: RetentionEntity; entityId: string; result: RetentionResult; runAt: Date }): Promise<void>;
}

export async function runRetentionJob(repository: RetentionRepository, runAt = new Date()) {
  const summary = { deleted: 0, anonymized: 0, alreadyProcessed: 0 };
  for (const rule of retentionRules) {
    const cutoff = new Date(runAt.getTime() - rule.retentionDays * 86_400_000);
    const ids = await repository.findExpired(rule.entity, cutoff);
    for (const entityId of ids) {
      const result = await repository.apply(rule.entity, entityId, rule.action);
      if (result === "deleted") summary.deleted += 1;
      if (result === "anonymized") summary.anonymized += 1;
      if (result === "already_processed") summary.alreadyProcessed += 1;
      await repository.audit({ action: "DATA_RETENTION_APPLIED", entity: rule.entity, entityId, result, runAt });
    }
  }
  return summary;
}
