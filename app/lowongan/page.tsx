import { JobCard } from "@/components/job-card";
import { findJobs, jobs } from "@/lib/jobs";

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ q?: string; region?: string; category?: string }> }) {
  const filters = await searchParams;
  const results = findJobs(filters.q, filters.region, filters.category);
  const regions = [...new Set(jobs.map((job) => job.region))];
  const categories = [...new Set(jobs.map((job) => job.category))];
  return (
    <main className="shell py-14">
      <p className="font-bold text-[var(--green)]">Peluang di seluruh Bali</p>
      <h1 className="mt-2 text-4xl font-black">Cari lowongan</h1>
      <form role="search" aria-label="Filter lowongan" className="my-9 grid gap-3 rounded-3xl border border-[var(--line)] bg-white p-4 md:grid-cols-[2fr_1fr_1fr_auto]">
        <label htmlFor="job-search" className="sr-only">Posisi atau perusahaan</label>
        <input id="job-search" name="q" type="search" defaultValue={filters.q} placeholder="Posisi atau perusahaan" className="rounded-2xl bg-[var(--cream)] px-4 py-3" />
        <label htmlFor="region-filter" className="sr-only">Wilayah</label>
        <select id="region-filter" name="region" defaultValue={filters.region} className="rounded-2xl bg-[var(--cream)] px-4 py-3"><option value="">Semua wilayah</option>{regions.map((value) => <option key={value}>{value}</option>)}</select>
        <label htmlFor="category-filter" className="sr-only">Kategori</label>
        <select id="category-filter" name="category" defaultValue={filters.category} className="rounded-2xl bg-[var(--cream)] px-4 py-3"><option value="">Semua kategori</option>{categories.map((value) => <option key={value}>{value}</option>)}</select>
        <button type="submit" className="pill bg-[var(--ink)] px-6 py-3 font-bold text-white">Terapkan</button>
      </form>
      <p aria-live="polite" className="mb-5 text-sm text-[var(--muted)]">{results.length} lowongan ditemukan</p>
      {results.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{results.map((job) => <JobCard key={job.slug} job={job} />)}</div> : <div className="rounded-3xl bg-[var(--cream)] p-12 text-center"><h2 className="text-2xl font-black">Belum ada hasil</h2><p className="mt-2 text-[var(--muted)]">Coba kata kunci atau filter lain.</p></div>}
    </main>
  );
}
