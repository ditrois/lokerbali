import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { seedBrowserData } from "../e2e/fixtures";

async function main() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const mode = process.argv[2];
  if (!["e2e", "lighthouse"].includes(mode))
    throw new Error("Specify e2e or lighthouse.");
  if (!process.env.DATABASE_TEST_URL || process.env.RAILWAY_ENVIRONMENT_ID)
    throw new Error(
      "Browser checks require a disposable DATABASE_TEST_URL outside a Railway environment.",
    );
  const url = new URL(process.env.DATABASE_TEST_URL);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("Use a PostgreSQL test database.");
  const schema = `lokerbali_browser_${randomUUID().replaceAll("-", "")}`;
  url.searchParams.set("schema", schema);
  Object.assign(process.env, {
    DATABASE_URL: url.toString(),
    APP_ENV: "test",
    AUTH_SECRET: randomBytes(32).toString("hex"),
    CRON_SECRET: randomBytes(32).toString("hex"),
    AUTH_TRUST_HOST: "true",
    AUTH_URL: "http://localhost:3000",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    STORAGE_DRIVER: "database",
    RESEND_API_KEY: "",
    ZERNIO_API_KEY: "",
    MIDTRANS_SERVER_KEY: "",
    CLOUDINARY_URL: "",
  });
  const prisma = new PrismaClient({
    datasources: { db: { url: url.toString() } },
  });
  try {
    try {
      execFileSync(
        process.execPath,
        ["node_modules/prisma/build/index.js", "migrate", "deploy"],
        { env: process.env, stdio: "pipe" },
      );
    } catch {
      throw new Error(
        "Could not provision the isolated browser-test schema; connection details are omitted.",
      );
    }
    await seedBrowserData(prisma);
    const cli =
      mode === "e2e"
        ? ["node_modules/@playwright/test/cli.js", "test"]
        : ["node_modules/@lhci/cli/src/cli.js", "autorun"];
    const child = spawn(process.execPath, cli, {
      env: process.env,
      stdio: "inherit",
    });
    process.exitCode = await new Promise<number>((resolve) => {
      child.on("error", () => resolve(1));
      child.on("exit", (code) => resolve(code ?? 1));
    });
  } finally {
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
}
main().catch(() => {
  console.error("Isolated browser verification failed.");
  process.exitCode = 1;
});
