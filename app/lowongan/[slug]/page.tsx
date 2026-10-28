import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicJob, salaryLabel } from "@/lib/catalogue";
import { LEGAL_VERSION } from "@/lib/legal";
import { appUrl } from "@/lib/security";
import { ActionForm } from "@/components/action-form";
import { PageMetric } from "@/components/analytics-consent";
import { Check, Field, HoneyPot, Select, Textarea } from "@/components/fields";
import { applicationAction, reportAction } from "@/app/actions";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const job = await getPublicJob((await params).slug);
  if (!job) return { robots: { index: false } };
  const active =
    job.status === "PUBLISHED" && !!job.expiresAt && job.expiresAt > new Date();
  return {
    title: `${job.title} — ${job.employer.company?.name}`,
    description: job.summary,
    alternates: { canonical: `/lowongan/${job.slug}` },
    robots: { index: active },
    openGraph: {
      title: job.title,
      description: job.summary,
      url: appUrl(`/lowongan/${job.slug}`),
      images: job.socialAssets.map((a) => ({ url: a.url, alt: a.altText })),
    },
  };
}
export default async function JobDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const job = await getPublicJob((await params).slug);
  if (!job) notFound();
  const company = job.employer.company!;
  const active =
    job.status === "PUBLISHED" && !!job.expiresAt && job.expiresAt > new Date();
  const employmentType: Record<string, string> = {
    "Full-time": "FULL_TIME",
    "Part-time": "PART_TIME",
    Contract: "CONTRACTOR",
    Internship: "INTERN",
  };
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: `${job.description}\n\n${job.qualifications}`,
    datePosted: job.publishedAt!.toISOString(),
    validThrough: job.expiresAt!.toISOString(),
    employmentType: employmentType[job.workType],
    hiringOrganization: {
      "@type": "Organization",
      name: company.name,
      ...(company.website ? { sameAs: company.website } : {}),
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        streetAddress: company.address,
        addressLocality: job.region,
        addressRegion: "Bali",
        addressCountry: "ID",
      },
    },
    ...(job.workplace === "Remote"
      ? {
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: {
            "@type": "Country",
            name: "Indonesia",
          },
        }
      : {}),
    ...(job.salaryMin !== null || job.salaryMax !== null
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: "IDR",
            value: {
              "@type": "QuantitativeValue",
              minValue: job.salaryMin ?? job.salaryMax,
              maxValue: job.salaryMax ?? job.salaryMin,
              unitText: "MONTH",
            },
          },
        }
      : {}),
  };
  return (
    <main className="shell py-14">
      <PageMetric event="detail" />
      {active && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c"),
          }}
        />
      )}
      {!active && (
        <p role="status" className="mb-8 rounded-2xl bg-amber-50 p-5 font-bold">
          Lowongan ini telah berakhir dan tidak menerima lamaran baru.{" "}
          <Link className="underline" href="/lowongan">
            Cari lowongan aktif
          </Link>
          .
        </p>
      )}
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <article>
          <Link
            href={`/perusahaan/${company.slug}`}
            className="font-bold text-[var(--green)] underline"
          >
            {company.name}
          </Link>
          {company.verifiedAt && (
            <span className="ml-3 text-sm font-bold">✓ Terverifikasi</span>
          )}
          <h1 className="mt-3 text-4xl font-black md:text-5xl">{job.title}</h1>
          <p className="mt-4 text-[var(--muted)]">
            {job.region} · {job.workType} · {job.workplace} · {job.experience}
          </p>
          <p className="mt-6 text-lg leading-8">{job.summary}</p>
          <hr className="my-8 border-[var(--line)]" />
          <h2 className="text-2xl font-bold">Tentang pekerjaan</h2>
          <p className="prose-block my-5">{job.description}</p>
          <h2 className="text-2xl font-bold">Kualifikasi</h2>
          <p className="prose-block my-5">{job.qualifications}</p>
          <p className="text-sm text-[var(--muted)]">
            Batas lamaran:{" "}
            {job.expiresAt!.toLocaleDateString("id-ID", {
              timeZone: "Asia/Makassar",
              dateStyle: "long",
            })}{" "}
            (WITA).
          </p>
        </article>
        <aside aria-label="Informasi lamaran" className="h-fit panel shadow-lg">
          <p className="text-sm text-[var(--muted)]">Kisaran gaji</p>
          <p className="mt-2 text-2xl font-bold">
            {salaryLabel(job.salaryMin, job.salaryMax)}
          </p>
          {active && (
            <a
              href={`/lowongan/${job.slug}/lamar`}
              className="mt-7 block rounded-full bg-[var(--green)] px-6 py-4 text-center font-bold text-white"
            >
              Lamar sekarang
            </a>
          )}
          <p className="mt-5 text-sm leading-6">
            LokerBali tidak pernah meminta biaya kepada kandidat. Jangan kirim
            uang atau informasi perbankan kepada perekrut.
          </p>
        </aside>
      </div>
      {active && job.applicationMethod === "INTERNAL" && (
        <section
          id="lamar"
          aria-labelledby="apply-title"
          className="mt-12 max-w-3xl panel"
        >
          <h2 id="apply-title" className="mb-6 text-2xl font-bold">
            Lamar {job.title}
          </h2>
          <ActionForm
            action={applicationAction.bind(null, job.id)}
            label="Kirim lamaran"
          >
            <Field
              label="Nama lengkap"
              name="name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
            />
            <Field
              label="Email kandidat"
              name="email"
              type="email"
              required
              autoComplete="email"
            />
            <Field
              label="Nomor telepon kandidat"
              name="phone"
              type="tel"
              required
              autoComplete="tel"
            />
            <Textarea
              label="Surat pengantar"
              name="coverLetter"
              required
              minLength={20}
              maxLength={5000}
            />
            <Field
              label="CV (opsional)"
              name="resume"
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              hint="JPG, PNG, atau PDF maksimal 5 MB. Hanya perusahaan ini dan admin dapat mengakses CV."
            />
            <HoneyPot />
            <Check
              name="consent"
              required
              label={`Saya menyetujui pemrosesan data lamaran untuk perusahaan ini sesuai Kebijakan Privasi LokerBali (versi ${LEGAL_VERSION}).`}
            />
            <Link href="/privasi" className="text-sm underline">
              Baca kebijakan privasi dan retensi
            </Link>
          </ActionForm>
        </section>
      )}
      {active && (
        <details className="mt-10 panel max-w-3xl">
          <summary className="cursor-pointer font-bold">
            Laporkan lowongan bermasalah
          </summary>
          <ActionForm
            action={reportAction.bind(null, job.id)}
            label="Kirim laporan"
            className="mt-5"
          >
            <Select label="Alasan laporan" name="reason">
              <option value="SCAM">Dugaan penipuan</option>
              <option value="CANDIDATE_FEE">Meminta biaya kandidat</option>
              <option value="DISCRIMINATION">
                Konten diskriminatif ilegal
              </option>
              <option value="OTHER">Lainnya</option>
            </Select>
            <Textarea
              label="Detail laporan"
              name="details"
              required
              minLength={10}
              maxLength={2000}
            />
            <HoneyPot />
          </ActionForm>
        </details>
      )}
    </main>
  );
}
