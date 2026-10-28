import { z } from "zod";

export const baliRegions = [
  { slug: "badung", name: "Badung" },
  { slug: "bangli", name: "Bangli" },
  { slug: "buleleng", name: "Buleleng" },
  { slug: "denpasar", name: "Denpasar" },
  { slug: "gianyar", name: "Gianyar" },
  { slug: "jembrana", name: "Jembrana" },
  { slug: "karangasem", name: "Karangasem" },
  { slug: "klungkung", name: "Klungkung" },
  { slug: "tabanan", name: "Tabanan" },
];

export const jobCategories = [
  { slug: "hospitality", name: "Hospitality" },
  { slug: "food-beverage", name: "Food & Beverage" },
  { slug: "marketing", name: "Marketing" },
  { slug: "technology", name: "Technology" },
  { slug: "finance", name: "Finance" },
  { slug: "sales", name: "Sales" },
  { slug: "administration", name: "Administration" },
  { slug: "retail", name: "Retail" },
  { slug: "education", name: "Education" },
  { slug: "healthcare", name: "Healthcare" },
  { slug: "operations", name: "Operations & Logistics" },
  { slug: "other", name: "Other" },
];

const name = z.string().trim().min(1).max(100);
const seedConfigSchema = z.object({
  plans: z.array(z.object({
    name,
    price: z.number().int().positive().max(2_147_483_647),
    durationDays: z.number().int().positive().max(3650),
    active: z.boolean().default(false),
  }).strict()).max(100).default([]),
  channels: z.array(z.object({
    key: z.string().trim().regex(/^[a-z][a-z0-9_-]{0,49}$/),
    name,
    active: z.boolean().default(false),
  }).strict()).max(100).default([]),
}).strict().superRefine((value, context) => {
  for (const [path, keys] of [
    ["plans", value.plans.map((plan) => plan.name.toLocaleLowerCase("id"))],
    ["channels", value.channels.map((channel) => channel.key)],
  ] as const) {
    if (new Set(keys).size !== keys.length) {
      context.addIssue({ code: "custom", path: [path], message: "Duplicate seed keys" });
    }
  }
});

export class SeedConfigurationError extends Error {}

/** Validate before connecting; never include raw configuration in error messages. */
export function parseSeedInput(config: unknown = {}, adminEmail?: string) {
  const parsed = seedConfigSchema.safeParse(config);
  if (!parsed.success) throw new SeedConfigurationError("Invalid seed configuration. See docs/database.md for the supported format.");

  let email: string | undefined;
  if (adminEmail !== undefined) {
    const parsedEmail = z.email().max(254).safeParse(adminEmail.trim().toLowerCase());
    if (!parsedEmail.success) throw new SeedConfigurationError("SEED_ADMIN_EMAIL must be a valid email address or omitted.");
    email = parsedEmail.data;
  }
  return { ...parsed.data, adminEmail: email };
}
