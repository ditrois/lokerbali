import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { publicJobWhere } from "@/lib/marketplace";
import { jobCard } from "@/lib/catalogue";
import { JobCard } from "@/components/job-card";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const company = await db.company.findFirst({
    where: {
      slug,
      active: true,
      employer: { user: { suspendedAt: null, closedAt: null } },
    },
    select: { name: true, description: true },
  });
  return company
    ? {
        title: company.name,
        description: company.description.slice(0, 160),
        alternates: { canonical: `/perusahaan/${slug}` },
      }
    : { robots: { index: false } };
}
export default async function PublicCompany({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const company = await db.company.findFirst({
    where: {
      slug: (await params).slug,
      active: true,
      employer: { user: { suspendedAt: null, closedAt: null } },
    },
  });
  if (!company) notFound();
  const jobs = await db.job.findMany({
    where: { employerId: company.employerId, ...publicJobWhere() },
    take: 100,
    orderBy: { publishedAt: "desc" },
    include: { employer: { include: { company: true } }, order: true },
  });
  return (
    <main className="shell py-14">
      <article className="panel">
        {company.logoAssetId && (
          <Image
            src={`/api/media/${company.logoAssetId}`}
            alt={`Logo ${company.name}`}
            width={80}
            height={80}
            unoptimized
            className="mb-5 rounded-2xl"
          />
        )}
        <p className="font-bold text-[var(--green)]">
          {company.verifiedAt
            ? "Perusahaan terverifikasi"
            : "Profil perusahaan"}
        </p>
        <h1 className="my-4 text-4xl font-black">{company.name}</h1>
        <p className="prose-block">{company.description}</p>
        <p className="mt-5">{company.address}</p>
        {company.website && (
          <a
            className="mt-4 inline-block font-bold underline"
            href={company.website}
            rel="noopener noreferrer"
          >
            Website perusahaan
          </a>
        )}
      </article>
      <h2 className="my-8 text-2xl font-bold">Lowongan aktif</h2>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {jobs.map((job) => (
          <JobCard key={job.id} job={jobCard(job)} />
        ))}
      </div>
      {!jobs.length && <p>Perusahaan ini belum memiliki lowongan aktif.</p>}
    </main>
  );
}
