import Link from "next/link";
import { JobCard } from "@/components/job-card";
import { db } from "@/lib/db";
import { searchPublicJobs } from "@/lib/catalogue";

export const dynamic = "force-dynamic";
export default async function Home() {
  const { jobs } = await searchPublicJobs(db, {}, new Date(), 6);
  return (
    <main>
      <section className="overflow-hidden bg-[var(--cream)] py-24">
        <div className="shell grid items-center gap-12 md:grid-cols-[1.2fr_.8fr]">
          <div>
            <p className="mb-5 text-sm font-black uppercase tracking-[.22em] text-[var(--green)]">
              Kerja bagus dimulai di sini
            </p>
            <h1 className="max-w-3xl text-5xl font-black leading-[1.02] tracking-tight md:text-7xl">
              Temukan pekerjaan yang cocok dengan hidupmu di Bali.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--muted)]">
              Lowongan lokal yang diperiksa, informasi yang jelas, dan akses
              langsung ke perusahaan.
            </p>
            <form
              action="/lowongan"
              role="search"
              className="mt-9 flex max-w-2xl flex-col gap-3 rounded-3xl bg-white p-3 shadow-xl sm:flex-row"
            >
              <label htmlFor="home-search" className="sr-only">
                Posisi atau perusahaan
              </label>
              <input
                id="home-search"
                name="q"
                type="search"
                autoComplete="off"
                placeholder="Posisi atau perusahaan"
                className="min-w-0 flex-1 rounded-2xl px-5 py-4"
              />
              <button
                type="submit"
                className="pill bg-[var(--green)] px-7 py-4 font-bold text-white"
              >
                Cari lowongan
              </button>
            </form>
          </div>
          <div className="rounded-[2.5rem] bg-[var(--ink)] p-9 text-white shadow-2xl">
            <p className="text-sm uppercase tracking-widest text-[var(--lime)]">
              Untuk perusahaan
            </p>
            <h2 className="mt-4 text-3xl font-black">
              Jangkau talenta Bali lebih cepat.
            </h2>
            <p className="mt-4 leading-7 text-white/70">
              Satu kali publikasi di website, lalu lowongan siap didistribusikan
              ke kanal sosial LokerBali.
            </p>
            <Link
              href="/perusahaan"
              className="cta-lime mt-8 inline-block rounded-full bg-[var(--lime)] px-6 py-3 font-bold"
            >
              Pelajari caranya
            </Link>
          </div>
        </div>
      </section>
      <section className="shell py-20">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="font-bold text-[var(--green)]">Terbaru</p>
            <h2 className="text-3xl font-black">Lowongan pilihan minggu ini</h2>
          </div>
          <Link href="/lowongan" className="font-bold">
            Lihat semua →
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {jobs.slice(0, 6).map((job) => (
            <JobCard key={job.slug} job={job} />
          ))}
        </div>
        {!jobs.length && (
          <div className="panel">
            <h3 className="text-xl font-bold">
              Peluang baru akan hadir di sini
            </h3>
            <p className="mt-3 text-[var(--muted)]">
              Belum ada lowongan aktif. Kembali lagi untuk melihat lowongan yang
              telah diperiksa tim kami.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
