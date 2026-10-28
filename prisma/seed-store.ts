import type { PrismaClient } from "@prisma/client";
import { baliRegions, jobCategories, parseSeedInput, SeedConfigurationError } from "./seed-data";

/** Insert missing records only. Re-running setup must not undo operational edits. */
export async function seedDatabase(prisma: PrismaClient, config: unknown = {}, adminEmail?: string) {
  const input = parseSeedInput(config, adminEmail);

  return prisma.$transaction(async (tx) => {
    const regions = await tx.baliRegion.createMany({ data: baliRegions, skipDuplicates: true });
    const categories = await tx.jobCategory.createMany({ data: jobCategories, skipDuplicates: true });
    const plans = await tx.postingPlan.createMany({ data: input.plans, skipDuplicates: true });
    const channels = await tx.socialChannel.createMany({ data: input.channels, skipDuplicates: true });
    let adminsCreated = 0;

    if (input.adminEmail) {
      const admins = await tx.user.createMany({
        data: [{ email: input.adminEmail, role: "ADMIN" }],
        skipDuplicates: true,
      });
      const admin = await tx.user.findUniqueOrThrow({ where: { email: input.adminEmail } });
      if (admin.role !== "ADMIN") {
        throw new SeedConfigurationError("Admin seed refused: the email belongs to a non-admin account. No seed changes were committed.");
      }
      adminsCreated = admins.count;
    }

    return {
      regionsCreated: regions.count,
      categoriesCreated: categories.count,
      plansCreated: plans.count,
      channelsCreated: channels.count,
      adminsCreated,
    };
  });
}
