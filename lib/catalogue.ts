import type { Job as DatabaseJob, Prisma, PrismaClient } from "@prisma/client";
import { cache } from "react";
import { db } from "./db";
import type { Job as CardJob } from "./jobs";
import { publicJobWhere } from "./marketplace";
import { experiences, workplaces, workTypes } from "./validation";

export type SearchFilters = {
  q?: string;
  region?: string;
  category?: string;
  workType?: string;
  workplace?: string;
  experience?: string;
  salaryMin?: string;
  page?: string;
};
export function parseFilters(input: SearchFilters) {
  input = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      typeof value === "string"
        ? value
        : Array.isArray(value) && typeof value[0] === "string"
          ? value[0]
          : "",
    ]),
  ) as SearchFilters;
  const option = (value: string | undefined, allowed: readonly string[]) =>
    allowed.includes(value ?? "") ? value : undefined;
  const salary = Number(input.salaryMin);
  return {
    q: (input.q ?? "").trim().slice(0, 100),
    region: (input.region ?? "").slice(0, 100),
    category: (input.category ?? "").slice(0, 100),
    workType: option(input.workType, workTypes),
    workplace: option(input.workplace, workplaces),
    experience: option(input.experience, experiences),
    salaryMin:
      input.salaryMin &&
      Number.isInteger(salary) &&
      salary >= 0 &&
      salary <= 1_000_000_000
        ? salary
        : undefined,
    page: Math.max(1, Math.min(1000, Math.floor(Number(input.page) || 1))),
  };
}
export const salaryLabel = (min: number | null, max: number | null) =>
  min === null && max === null
    ? "Gaji dapat didiskusikan"
    : `Rp${(min ?? max ?? 0).toLocaleString("id-ID")}${max !== null && max !== min ? `–${max.toLocaleString("id-ID")}` : ""} / bulan`;
export function jobCard(
  job: DatabaseJob & {
    employer: { company: { name: string } | null };
    order: { featuredSnapshot: boolean; urgentSnapshot?: boolean } | null;
  },
): CardJob {
  return {
    slug: job.slug,
    title: job.title,
    company: job.employer.company?.name ?? "Perusahaan",
    region: job.region,
    category: job.category,
    workType: job.workType as CardJob["workType"],
    workplace: job.workplace as CardJob["workplace"],
    salary: salaryLabel(job.salaryMin, job.salaryMax),
    summary: job.summary,
    publishedAt: job.publishedAt?.toISOString() ?? "",
    expiresAt: job.expiresAt?.toISOString() ?? "",
    featured: job.order?.featuredSnapshot ?? false,
    urgent: job.order?.urgentSnapshot ?? false,
  };
}
export async function searchPublicJobs(
  prisma: PrismaClient,
  input: SearchFilters = {},
  now = new Date(),
  pageSize = 12,
) {
  const filters = parseFilters(input);
  const where: Prisma.JobWhereInput = {
    ...publicJobWhere(now),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: "insensitive" } },
            { summary: { contains: filters.q, mode: "insensitive" } },
            {
              employer: {
                company: { name: { contains: filters.q, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
    ...(filters.region ? { region: filters.region } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.workType ? { workType: filters.workType } : {}),
    ...(filters.workplace ? { workplace: filters.workplace } : {}),
    ...(filters.experience ? { experience: filters.experience } : {}),
    ...(filters.salaryMin !== undefined
      ? { salaryMax: { gte: filters.salaryMin } }
      : {}),
  };
  // Keep keyword OR separate from the visibility AND, including suspension checks.
  const publicVisibility = publicJobWhere(now);
  const [total, rows] = await prisma.$transaction(
    [
      prisma.job.count({ where: { AND: [publicVisibility, where] } }),
      prisma.job.findMany({
        where: { AND: [publicVisibility, where] },
        include: { employer: { include: { company: true } }, order: true },
        orderBy: [
          { order: { featuredSnapshot: "desc" } },
          { publishedAt: "desc" },
          { id: "asc" },
        ],
        skip: (filters.page - 1) * pageSize,
        take: pageSize,
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return {
    total,
    page: filters.page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    jobs: rows.map(jobCard),
  };
}
export const getPublicJob = cache(async (slug: string) =>
  db.job.findFirst({
    where: {
      slug,
      status: { in: ["PUBLISHED", "EXPIRED"] },
      publishedAt: { not: null },
      takenDownAt: null,
      employer: {
        company: { active: true },
        user: { suspendedAt: null, closedAt: null },
      },
    },
    include: {
      employer: { include: { company: true } },
      socialAssets: {
        where: { variant: "square" },
        orderBy: { publicationVersion: "desc" },
        take: 1,
      },
      order: true,
    },
  }),
);
