import type { Prisma, PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { attribution } from "./attribution";

export const metricEvents = [
  "search",
  "detail",
  "apply",
  "application",
  "checkout",
  "payment",
  "publish",
  "autopost",
] as const;
export type MetricEvent = (typeof metricEvents)[number];
export async function recordMetric(
  tx: Prisma.TransactionClient | PrismaClient,
  event: MetricEvent,
  input: { source?: string; medium?: string; campaign?: string } = {},
  now = new Date(),
) {
  const day = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const tags = attribution(input);
  const key = createHash("sha256")
    .update(JSON.stringify([event, day.toISOString(), tags]))
    .digest("hex");
  await tx.funnelMetric.upsert({
    where: { key },
    create: { key, day, event, ...tags },
    update: { count: { increment: 1 } },
  });
}
