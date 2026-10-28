import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { publicJobWhere } from "@/lib/marketplace";
import { appUrl } from "@/lib/security";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const jobs = await db.job.findMany({
    where: publicJobWhere(),
    select: { slug: true, updatedAt: true },
    take: 45000,
  });
  const companies = await db.company.findMany({
    where: {
      active: true,
      employer: { user: { suspendedAt: null, closedAt: null } },
    },
    select: { slug: true, updatedAt: true },
    take: 4500,
  });
  return [
    ...[
      "/",
      "/lowongan",
      "/perusahaan",
      "/privasi",
      "/ketentuan",
      "/hak-data",
    ].map((path) => ({ url: appUrl(path) })),
    ...jobs.map((job) => ({
      url: appUrl(`/lowongan/${job.slug}`),
      lastModified: job.updatedAt,
    })),
    ...companies.map((company) => ({
      url: appUrl(`/perusahaan/${company.slug}`),
      lastModified: company.updatedAt,
    })),
  ];
}
