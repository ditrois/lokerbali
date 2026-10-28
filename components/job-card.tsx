import Link from "next/link";
import type { Job } from "@/lib/jobs";

export function JobCard({ job }: { job: Job }) {
  const headingId = `job-${job.slug}`;
  return (
    <article
      aria-labelledby={headingId}
      className="rounded-3xl border border-[var(--line)] bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-2xl bg-[var(--cream)] text-lg font-black"
        >
          {job.company.charAt(0)}
        </div>
        {job.featured && (
          <span className="pill bg-[var(--lime)] px-3 py-1 text-xs font-bold">
            Unggulan
          </span>
        )}
        {job.urgent && (
          <span className="pill bg-amber-100 px-3 py-1 text-xs font-bold">
            Mendesak
          </span>
        )}
      </div>
      <p className="text-sm font-semibold text-[var(--green)]">{job.company}</p>
      <h2 id={headingId} className="mt-1 text-xl font-black">
        {job.title}
      </h2>
      <p className="mt-2 text-sm text-[var(--muted)]">
        {job.region} · {job.workType} · {job.workplace}
      </p>
      <p className="mt-5 font-bold">{job.salary}</p>
      <Link
        href={`/lowongan/${job.slug}`}
        aria-label={`Lihat lowongan ${job.title} di ${job.company}`}
        className="mt-6 inline-block text-sm font-bold text-[var(--green)]"
      >
        Lihat lowongan <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}
