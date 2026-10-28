import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, expect } from "vitest";

export function testDatabase() {
  const source = process.env.DATABASE_TEST_URL;
  if (!source)
    throw new Error(
      "DATABASE_TEST_URL is required; database tests never fall back to DATABASE_URL.",
    );
  const url = new URL(source);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("Use a disposable PostgreSQL database.");
  const schema = `lokerbali_test_${randomUUID().replaceAll("-", "")}`;
  url.searchParams.set("schema", schema);
  const prisma = new PrismaClient({
    datasources: { db: { url: url.toString() } },
  });
  function runPrisma(args: string[]) {
    try {
      return execFileSync(
        process.execPath,
        ["node_modules/prisma/build/index.js", ...args],
        {
          env: { ...process.env, DATABASE_URL: url.toString() },
          encoding: "utf8",
          stdio: "pipe",
          timeout: 25_000,
        },
      );
    } catch {
      throw new Error(
        "Prisma check failed in the isolated test schema; connection strings are omitted.",
      );
    }
  }
  beforeAll(async () => {
    process.env.AUTH_SECRET =
      "isolated-integration-test-secret-never-use-in-production";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.STORAGE_DRIVER = "database";
    runPrisma(["migrate", "deploy"]);
    const [current] = await prisma.$queryRaw<
      { schema: string }[]
    >`SELECT current_schema() AS schema`;
    expect(current.schema).toBe(schema);
  });
  beforeEach(async () => {
    const tables = await prisma.$queryRaw<
      { tablename: string }[]
    >`SELECT tablename FROM pg_tables WHERE schemaname = ${schema} AND tablename <> '_prisma_migrations'`;
    const names = tables.map(({ tablename }) => {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(tablename))
        throw new Error("Unexpected table identifier");
      return `"${schema}"."${tablename}"`;
    });
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names.join(",")} CASCADE`);
  });
  afterAll(async () => {
    try {
      await prisma.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${schema}" CASCADE`,
      );
    } finally {
      await prisma.$disconnect();
    }
  });
  return { prisma, runPrisma, schema };
}
