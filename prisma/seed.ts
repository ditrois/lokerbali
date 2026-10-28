import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { SeedConfigurationError } from "./seed-data";
import { seedDatabase } from "./seed-store";

const prisma = new PrismaClient();

async function main() {
  let config: unknown = {};
  if (process.env.LOKERBALI_SEED_CONFIG) {
    try {
      config = JSON.parse(await readFile(process.env.LOKERBALI_SEED_CONFIG, "utf8"));
    } catch {
      throw new SeedConfigurationError("Cannot read seed configuration. Supply a readable JSON file via LOKERBALI_SEED_CONFIG.");
    }
  }
  const created = await seedDatabase(prisma, config, process.env.SEED_ADMIN_EMAIL);
  console.info(JSON.stringify({ event: "database.seed.completed", ...created }));
}

main().catch((cause: unknown) => {
  console.error(cause instanceof SeedConfigurationError
    ? cause.message
    : "Database seed failed. Check database connectivity, applied migrations, and seed configuration.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
