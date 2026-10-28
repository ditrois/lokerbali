import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function DashboardPage() {
  const user = await requireUser("EMPLOYER");
  const [jobs, counts] = await Promise.all([
    db.job.findMany({
      where: { employer: { userId: user.id } },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    db.job.groupBy({
      by: ["status"],
      where: { employer: { userId: user.id } },
      _count: true,
    }),
  ]);
  const labels: Record<string, string> = {
    DRAFT: "Draft",
    AWAITING_PAYMENT: "Menunggu pembayaran",
    UNDER_REVIEW: "Dalam review",
    PUBLISHED: "Tayang",
  };
  return (
    <main className="shell py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-bold text-[var(--green)]">Dashboard perusahaan</p>
          <h1 className="mt-2 text-4xl font-black">Kelola lowongan</h1>
        </div>
        <Link
          href="/dashboard/lowongan/baru"
          className="pill bg-[var(--green)] px-6 py-4 font-bold text-white"
        >
          + Buat lowongan
        </Link>
      </div>
      <dl className="my-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(labels).map(([status, label]) => (
          <div key={status} className="panel">
            <dt className="text-sm text-[var(--muted)]">{label}</dt>
            <dd className="mt-2 text-4xl font-black">
              {counts.find((c) => c.status === status)?._count ?? 0}
            </dd>
          </div>
        ))}
      </dl>
      <section aria-label="Daftar lowongan" className="space-y-4">
        {jobs.length ? (
          jobs.map((job) => (
            <article
              key={job.id}
              className="panel flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <h2 className="text-xl font-bold">
                  <Link
                    className="underline"
                    href={`/dashboard/lowongan/${job.id}`}
                  >
                    {job.title}
                  </Link>
                </h2>
                <p className="mt-2 text-sm">
                  {job.region} · {job.status.replaceAll("_", " ")}
                </p>
              </div>
              <Link
                href={`/dashboard/lowongan/${job.id}`}
                className="font-bold text-[var(--green)]"
              >
                Kelola lowongan →
              </Link>
            </article>
          ))
        ) : (
          <div className="panel">
            <h2 className="text-xl font-bold">Belum ada lowongan</h2>
            <p className="mt-3">
              Lengkapi{" "}
              <Link href="/dashboard/perusahaan" className="underline">
                profil perusahaan
              </Link>
              , lalu buat lowongan pertama Anda.
            </p>
          </div>
        )}
      </section>
      {jobs.length === 50 && (
        <p className="mt-4 text-sm">
          Menampilkan 50 lowongan yang terakhir diperbarui.
        </p>
      )}
    </main>
  );
}
