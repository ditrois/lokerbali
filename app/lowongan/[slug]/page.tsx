import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { jobs } from "@/lib/jobs";

export function generateStaticParams() { return jobs.map(({ slug }) => ({ slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const job = jobs.find((item) => item.slug === slug);
  return job ? { title: job.title, description: `${job.title} di ${job.company}, ${job.region}.` } : {};
}

export default async function JobDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const job = jobs.find((item) => item.slug === slug);
  if (!job) notFound();
  const structuredData = { "@context": "https://schema.org", "@type": "JobPosting", title: job.title, description: job.summary, datePosted: job.publishedAt, validThrough: job.expiresAt, employmentType: job.workType.toUpperCase().replace("-", "_"), hiringOrganization: { "@type": "Organization", name: job.company }, jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressRegion: job.region, addressCountry: "ID" } } };
  return (
    <main className="shell py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <article><p className="font-bold text-[var(--green)]">{job.company}</p><h1 className="mt-2 text-4xl font-black md:text-5xl">{job.title}</h1><p className="mt-4 text-[var(--muted)]">{job.region} · {job.workType} · {job.workplace}</p><hr className="my-9 border-[var(--line)]" /><h2 className="text-2xl font-black">Tentang pekerjaan</h2><p className="mt-4 max-w-3xl text-lg leading-8 text-[var(--muted)]">{job.summary} Kandidat diharapkan komunikatif, bertanggung jawab, dan siap berkembang bersama tim.</p><h2 className="mt-9 text-2xl font-black">Kualifikasi</h2><ul className="mt-4 list-disc space-y-3 pl-6 text-[var(--muted)]"><li>Berdomisili di Bali atau siap bekerja sesuai lokasi.</li><li>Memiliki pengalaman atau minat yang relevan.</li><li>Tidak dipungut biaya dalam proses rekrutmen.</li></ul></article>
        <aside aria-label="Informasi lamaran" className="h-fit rounded-3xl border border-[var(--line)] bg-white p-7 shadow-lg"><p className="text-sm text-[var(--muted)]">Kisaran gaji</p><p className="mt-1 text-2xl font-black">{job.salary}</p><button type="button" aria-label={`Lamar sekarang: ${job.title} di ${job.company}`} className="mt-7 w-full rounded-full bg-[var(--green)] px-6 py-4 font-bold text-white">Lamar sekarang</button><p className="mt-4 text-center text-xs leading-5 text-[var(--muted)]">LokerBali tidak pernah meminta biaya kepada kandidat.</p><p className="mt-4 text-center text-xs leading-5 text-[var(--muted)]">Saat mengirim lamaran, kandidat harus menyetujui pemrosesan data sesuai <Link className="font-bold underline" href="/privasi">Kebijakan Privasi</Link>.</p></aside>
      </div>
    </main>
  );
}
