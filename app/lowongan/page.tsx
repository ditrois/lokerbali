import Link from "next/link";
import { JobCard } from "@/components/job-card";
import { PageMetric } from "@/components/analytics-consent";
import { Field, Select } from "@/components/fields";
import { db } from "@/lib/db";
import { searchPublicJobs, type SearchFilters } from "@/lib/catalogue";
import { experiences, workplaces, workTypes } from "@/lib/validation";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchFilters>;
}) {
  const filters = await searchParams;
  return {
    title: "Cari lowongan kerja Bali",
    alternates: { canonical: "/lowongan" },
    robots: { index: !Object.values(filters).some(Boolean) },
  };
}
export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<SearchFilters>;
}) {
  const filters = await searchParams;
  const [results, regions, categories] = await Promise.all([
    searchPublicJobs(db, filters),
    db.baliRegion.findMany({ orderBy: { name: "asc" } }),
    db.jobCategory.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const pageUrl = (page: number) => {
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => typeof v === "string") as [
        string,
        string,
      ][],
    );
    query.set("page", String(page));
    return `/lowongan?${query}`;
  };
  return (
    <main className="shell py-14">
      <PageMetric event="search" />
      <p className="font-bold text-[var(--green)]">Peluang di seluruh Bali</p>
      <h1 className="mt-2 text-4xl font-black">Cari lowongan</h1>
      <form
        role="search"
        aria-label="Filter lowongan"
        className="my-9 panel grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Field
          label="Posisi atau perusahaan"
          name="q"
          type="search"
          defaultValue={filters.q}
          maxLength={100}
        />
        <Select label="Wilayah" name="region" defaultValue={filters.region}>
          <option value="">Semua wilayah</option>
          {regions.map((r) => (
            <option key={r.id}>{r.name}</option>
          ))}
        </Select>
        <Select
          label="Kategori"
          name="category"
          defaultValue={filters.category}
        >
          <option value="">Semua kategori</option>
          {categories.map((r) => (
            <option key={r.id}>{r.name}</option>
          ))}
        </Select>
        <Select
          label="Tipe kerja"
          name="workType"
          defaultValue={filters.workType}
        >
          <option value="">Semua tipe kerja</option>
          {workTypes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select
          label="Tempat kerja"
          name="workplace"
          defaultValue={filters.workplace}
        >
          <option value="">Semua tempat kerja</option>
          {workplaces.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select
          label="Pengalaman"
          name="experience"
          defaultValue={filters.experience}
        >
          <option value="">Semua pengalaman</option>
          {experiences.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Field
          label="Gaji minimum (IDR/bulan)"
          name="salaryMin"
          type="number"
          min={0}
          max={1000000000}
          defaultValue={filters.salaryMin}
        />
        <div className="flex items-end gap-4">
          <button
            type="submit"
            className="pill bg-[var(--ink)] px-6 py-3 font-bold text-white"
          >
            Terapkan
          </button>
          <Link className="py-3 underline" href="/lowongan">
            Reset
          </Link>
        </div>
      </form>
      <p aria-live="polite" className="mb-5 text-sm text-[var(--muted)]">
        {results.total} lowongan ditemukan
      </p>
      {results.jobs.length ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {results.jobs.map((job) => (
            <JobCard key={job.slug} job={job} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl bg-[var(--cream)] p-12 text-center">
          <h2 className="text-2xl font-black">Belum ada hasil</h2>
          <p className="mt-2 text-[var(--muted)]">
            Coba kata kunci atau filter lain.
          </p>
        </div>
      )}
      <nav
        aria-label="Halaman lowongan"
        className="mt-9 flex flex-wrap justify-center gap-6"
      >
        {results.page > 1 && (
          <Link
            href={pageUrl(results.page - 1)}
            className="font-bold underline"
          >
            Sebelumnya
          </Link>
        )}
        <span>
          Halaman {results.page} dari {results.pages}
        </span>
        {results.page < results.pages && (
          <Link
            href={pageUrl(results.page + 1)}
            className="font-bold underline"
          >
            Berikutnya
          </Link>
        )}
      </nav>
    </main>
  );
}
