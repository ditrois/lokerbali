import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Select } from "@/components/fields";
import { applicationStatusAction } from "@/app/actions";
export default async function CandidatesPage() {
  const user = await requireUser("EMPLOYER");
  const applications = await db.jobApplication.findMany({
    where: { job: { employer: { userId: user.id } }, anonymizedAt: null },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { job: { select: { title: true } } },
  });
  return (
    <main className="shell py-12">
      <h1 className="mb-8 text-3xl font-black">Lamaran kandidat</h1>
      <div className="grid gap-5 md:grid-cols-2">
        {applications.map((a) => (
          <article key={a.id} className="panel">
            <h2 className="text-xl font-bold">{a.name}</h2>
            <p className="mt-2 font-bold text-[var(--green)]">{a.job.title}</p>
            <p className="mt-3">
              {a.email} · {a.phone}
            </p>
            <p className="prose-block my-5">{a.coverLetter}</p>
            {a.resumeAssetId && (
              <Link
                href={`/api/media/${a.resumeAssetId}`}
                className="mb-5 inline-block font-bold underline"
              >
                Unduh CV {a.name}
              </Link>
            )}
            <ActionForm
              action={applicationStatusAction.bind(null, a.id)}
              label="Perbarui status kandidat"
            >
              <Select
                name="status"
                label="Status kandidat"
                defaultValue={a.status}
              >
                {["NEW", "REVIEWED", "SHORTLISTED", "REJECTED"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </ActionForm>
          </article>
        ))}
      </div>
      {!applications.length && (
        <p className="panel">
          Belum ada lamaran. Data kandidat hanya tersedia untuk lowongan
          perusahaan Anda.
        </p>
      )}
    </main>
  );
}
