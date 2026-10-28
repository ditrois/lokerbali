import { existsSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { runMaintenance } from "../lib/maintenance";
import { logEvent } from "../lib/security";
if (existsSync(".env")) process.loadEnvFile(".env");
const prisma = new PrismaClient();
let stopping = false;
process.once("SIGTERM", () => {
  stopping = true;
});
process.once("SIGINT", () => {
  stopping = true;
});
async function main() {
  try {
    while (!stopping) {
      try {
        await runMaintenance(prisma);
      } catch {
        logEvent("worker.cycle.failed");
      }
      // Short waits allow prompt shutdown; tasks themselves use bounded provider timeouts.
      for (let i = 0; i < 6 && !stopping; i++) await setTimeout(10_000);
    }
  } finally {
    await prisma.$disconnect();
  }
}
main().catch(() => {
  logEvent("worker.stopped.unexpectedly");
  process.exitCode = 1;
});
