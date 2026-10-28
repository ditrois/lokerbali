import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { baliRegions, jobCategories } from "../../prisma/seed-data";
import { seedDatabase } from "../../prisma/seed-store";

const sourceUrl = process.env.DATABASE_TEST_URL;
if (!sourceUrl) throw new Error("Set DATABASE_TEST_URL to a disposable PostgreSQL database. Tests never use DATABASE_URL.");
const testUrl = new URL(sourceUrl);
if (!["postgres:", "postgresql:"].includes(testUrl.protocol)) throw new Error("DATABASE_TEST_URL must use PostgreSQL.");
const schema = `lokerbali_test_${randomUUID().replaceAll("-", "")}`;
testUrl.searchParams.set("schema", schema);
const prisma = new PrismaClient({ datasources: { db: { url: testUrl.toString() } } });

function runPrisma(args: string[]) {
  try {
    return execFileSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
      env: { ...process.env, DATABASE_URL: testUrl.toString() },
      encoding: "utf8",
      stdio: "pipe",
      timeout: 25_000,
    });
  } catch {
    // CLI exceptions can contain connection strings. Never forward them to CI logs.
    throw new Error("Prisma database check failed in the isolated test schema.");
  }
}

const config = {
  plans: [{ name: "Integration test plan", price: 100000, durationDays: 30 }],
  channels: [{ key: "instagram", name: "Instagram" }, { key: "facebook", name: "Facebook" }],
};
const adminEmail = "admin@example.test";

beforeAll(async () => {
  runPrisma(["migrate", "deploy"]);
  const [current] = await prisma.$queryRaw<{ schema: string }[]>`SELECT current_schema() AS schema`;
  expect(current.schema).toBe(schema);
});

beforeEach(async () => {
  // schema is generated above; no caller-controlled identifier enters this statement.
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${schema}"."User", "${schema}"."BaliRegion", "${schema}"."JobCategory", "${schema}"."PostingPlan", "${schema}"."SocialChannel" CASCADE`);
});

afterAll(async () => {
  try {
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  } finally {
    await prisma.$disconnect();
  }
});

describe("PostgreSQL migrations and seed", () => {
  it("deploys the checked-in migration twice and matches the Prisma schema without drift", () => {
    expect(runPrisma(["migrate", "deploy"])).toContain("No pending migrations");
    runPrisma(["migrate", "diff", "--from-schema-datasource", "prisma/schema.prisma", "--to-schema-datamodel", "prisma/schema.prisma", "--exit-code"]);
  });

  it("seeds all nine Bali regions and categories without assuming business decisions", async () => {
    await seedDatabase(prisma);
    expect(await prisma.baliRegion.count()).toBe(9);
    expect(await prisma.jobCategory.count()).toBe(jobCategories.length);
    expect(await prisma.postingPlan.count()).toBe(0);
    expect(await prisma.socialChannel.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });

  it("can seed a new database twice without duplicate rows or changing IDs", async () => {
    expect(await seedDatabase(prisma, config, " Admin@Example.Test ")).toEqual({
      regionsCreated: 9, categoriesCreated: jobCategories.length, plansCreated: 1, channelsCreated: 2, adminsCreated: 1,
    });
    const first = {
      regions: await prisma.baliRegion.findMany({ orderBy: { slug: "asc" } }),
      plans: await prisma.postingPlan.findMany(),
      channels: await prisma.socialChannel.findMany({ orderBy: { key: "asc" } }),
      users: await prisma.user.findMany(),
    };
    expect(await seedDatabase(prisma, config, adminEmail)).toEqual({
      regionsCreated: 0, categoriesCreated: 0, plansCreated: 0, channelsCreated: 0, adminsCreated: 0,
    });
    expect(await prisma.baliRegion.findMany({ orderBy: { slug: "asc" } })).toEqual(first.regions);
    expect(await prisma.postingPlan.findMany()).toEqual(first.plans);
    expect(await prisma.socialChannel.findMany({ orderBy: { key: "asc" } })).toEqual(first.channels);
    expect(await prisma.user.findMany()).toEqual(first.users);
    expect(first.plans[0].active).toBe(false);
    expect(first.channels.every((channel) => !channel.active)).toBe(true);
    expect(first.users[0]).toMatchObject({ role: "ADMIN", passwordHash: null, email: adminEmail });
  });

  it("preserves operator edits, credentials, suspension, and existing order snapshots", async () => {
    await seedDatabase(prisma, config, adminEmail);
    const plan = await prisma.postingPlan.findUniqueOrThrow({ where: { name: config.plans[0].name } });
    const job = await prisma.job.create({ data: {
      slug: "test-job", title: "Test job", description: "Test description",
      region: "Badung", category: "Hospitality", workType: "Full-time", workplace: "On-site",
      applicationMethod: "email", applicationTarget: "employer@example.test",
      employer: { create: { companyName: "Test company", user: { create: { email: "employer@example.test" } } } },
    } });
    const order = await prisma.order.create({ data: {
      employerId: job.employerId, jobId: job.id, planId: plan.id,
      priceSnapshot: plan.price, durationDaysSnapshot: plan.durationDays,
    } });
    const editedPlan = await prisma.postingPlan.update({ where: { id: plan.id }, data: { price: 200000, durationDays: 14, active: true } });
    const editedChannel = await prisma.socialChannel.update({ where: { key: "instagram" }, data: { name: "Verified Instagram", active: true } });
    const editedRegion = await prisma.baliRegion.update({ where: { slug: "badung" }, data: { name: "Kabupaten Badung" } });
    const editedCategory = await prisma.jobCategory.update({ where: { slug: "hospitality" }, data: { active: false } });
    const editedAdmin = await prisma.user.update({ where: { email: adminEmail }, data: { passwordHash: "test-only-existing-hash", suspendedAt: new Date("2026-10-01T00:00:00Z") } });

    await seedDatabase(prisma, config, adminEmail);
    expect(await prisma.postingPlan.findUnique({ where: { id: plan.id } })).toEqual(editedPlan);
    expect(await prisma.socialChannel.findUnique({ where: { id: editedChannel.id } })).toEqual(editedChannel);
    expect(await prisma.baliRegion.findUnique({ where: { id: editedRegion.id } })).toEqual(editedRegion);
    expect(await prisma.jobCategory.findUnique({ where: { id: editedCategory.id } })).toEqual(editedCategory);
    expect(await prisma.user.findUnique({ where: { email: adminEmail } })).toEqual(editedAdmin);
    expect(await prisma.order.findUnique({ where: { id: order.id } })).toEqual(order);
  });

  it("refuses to promote an existing employer and rolls back every seed write", async () => {
    const employer = await prisma.user.create({ data: { email: adminEmail, passwordHash: "unchanged" } });
    await expect(seedDatabase(prisma, config, adminEmail)).rejects.toThrow("non-admin account");
    expect(await prisma.user.findUnique({ where: { id: employer.id } })).toEqual(employer);
    expect(await prisma.baliRegion.count()).toBe(0);
    expect(await prisma.jobCategory.count()).toBe(0);
    expect(await prisma.postingPlan.count()).toBe(0);
    expect(await prisma.socialChannel.count()).toBe(0);
  });

  it("handles concurrent setup runs without creating duplicates", async () => {
    const results = await Promise.all([
      seedDatabase(prisma, config, adminEmail),
      seedDatabase(prisma, config, adminEmail),
    ]);
    expect(results.reduce((sum, result) => sum + result.regionsCreated, 0)).toBe(baliRegions.length);
    expect(await prisma.baliRegion.count()).toBe(9);
    expect(await prisma.jobCategory.count()).toBe(jobCategories.length);
    expect(await prisma.postingPlan.count()).toBe(1);
    expect(await prisma.socialChannel.count()).toBe(2);
    expect(await prisma.user.count()).toBe(1);
  });

  it("enforces publication and per-channel uniqueness in the migrated database", async () => {
    await seedDatabase(prisma, config);
    const job = await prisma.job.create({ data: {
      slug: "unique-publication", title: "Test job", description: "Test description",
      region: "Badung", category: "Hospitality", workType: "Full-time", workplace: "On-site",
      applicationMethod: "email", applicationTarget: "employer@example.test",
      employer: { create: { companyName: "Test company", user: { create: { email: "employer@example.test" } } } },
    } });
    const publication = { jobId: job.id, publicationVersion: 1 };
    const autopost = await prisma.autopostJob.create({ data: publication });
    await expect(prisma.autopostJob.create({ data: publication })).rejects.toMatchObject({ code: "P2002" });
    const channel = await prisma.socialChannel.findUniqueOrThrow({ where: { key: "instagram" } });
    const result = { autopostJobId: autopost.id, channelId: channel.id };
    await prisma.autopostResult.create({ data: result });
    await expect(prisma.autopostResult.create({ data: result })).rejects.toMatchObject({ code: "P2002" });
    await expect(prisma.autopostResult.create({ data: { ...result, channelId: "missing-channel" } })).rejects.toMatchObject({ code: "P2003" });
  });
});
