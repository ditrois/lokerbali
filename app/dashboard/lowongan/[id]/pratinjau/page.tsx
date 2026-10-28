import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
export default async function PreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser("EMPLOYER");
  const { id } = await params;
  const job = await db.job.findFirst({
    where: { id, employer: { userId: user.id } },
    include: { employer: { include: { company: true } } },
  });
  if (!job) notFound();
  return (
    <main className="shell max-w-4xl py-12">
      <p className="mb-6 rounded-xl bg-amber-50 p-4 font-bold">
        Pratinjau privat · {job.status}
      </p>
      <article className="panel">
        <p className="font-bold text-[var(--green)]">
          {job.employer.company?.name}
        </p>
        <h1 className="my-4 text-4xl font-black">{job.title}</h1>
        <p>
          {job.region} · {job.workType} · {job.workplace}
        </p>
        <p className="my-6 text-lg">{job.summary}</p>
        <h2 className="text-2xl font-bold">Deskripsi pekerjaan</h2>
        <p className="prose-block my-4">{job.description}</p>
        <h2 className="text-2xl font-bold">Kualifikasi</h2>
        <p className="prose-block mt-4">{job.qualifications}</p>
      </article>
    </main>
  );
}
