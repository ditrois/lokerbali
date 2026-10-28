import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { siteSettings } from "@/lib/marketplace";
import { tokenHash } from "@/lib/security";
import { JobForm } from "@/components/job-form";
import { ActionForm } from "@/components/action-form";
import { Check, Select } from "@/components/fields";
import {
  checkoutAction,
  submitReviewAction,
  deleteDraftAction,
} from "@/app/actions";
export default async function EditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser("EMPLOYER");
  const { id } = await params;
  const job = await db.job.findFirst({
    where: { id, employer: { userId: user.id } },
    include: {
      order: true,
      moderationReviews: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!job) notFound();
  const [regions, categories, plans, settings] = await Promise.all([
    db.baliRegion.findMany({ orderBy: { name: "asc" } }),
    db.jobCategory.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
    db.postingPlan.findMany({
      where: { active: true },
      orderBy: { price: "asc" },
    }),
    siteSettings(db),
  ]);
  return (
    <main className="shell py-12">
      <p className="text-sm font-bold text-[var(--green)]">
        {job.status.replaceAll("_", " ")}
      </p>
      <h1 className="mt-2 text-3xl font-black">{job.title}</h1>
      <div className="my-6 flex flex-wrap gap-5">
        <Link
          href={`/dashboard/lowongan/${id}/pratinjau`}
          className="font-bold underline"
        >
          Pratinjau lowongan
        </Link>
        {job.status === "PUBLISHED" && (
          <Link href={`/lowongan/${job.slug}`} className="underline">
            Halaman publik
          </Link>
        )}
        {job.order && (
          <Link
            className="font-bold underline"
            href={`/dashboard/order/${job.order.id}`}
          >
            Lihat order dan pembayaran
          </Link>
        )}
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_320px]">
        <section aria-label="Edit lowongan">
          {!["EXPIRED", "REJECTED"].includes(job.status) ? (
            <JobForm
              job={job}
              regions={regions}
              categories={categories}
              requireSalary={settings.requireSalary}
            />
          ) : (
            <div className="panel">
              Lowongan ini sudah ditutup. Buat lowongan baru untuk merekrut
              kembali.
            </div>
          )}
        </section>
        <aside className="space-y-5" aria-label="Status lowongan">
          {!job.order && (
            <div className="panel">
              <h2 className="mb-4 text-xl font-bold">Pilih paket</h2>
              {settings.checkoutEnabled &&
              settings.refundPolicy.trim() &&
              plans.length ? (
                <ActionForm
                  action={checkoutAction.bind(null, id)}
                  label="Lanjut ke pembayaran"
                >
                  <input
                    type="hidden"
                    name="refundPolicySeenHash"
                    value={tokenHash(settings.refundPolicy.trim())}
                  />
                  <Select label="Paket posting" name="planId">
                    {plans.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name} · Rp{p.price.toLocaleString("id-ID")} ·{" "}
                        {p.durationDays} hari
                      </option>
                    ))}
                  </Select>
                  <section aria-label="Ketentuan pengembalian dana">
                    <h3 className="font-bold">Ketentuan pengembalian dana</h3>
                    <p className="prose-block mt-2 text-sm">
                      {settings.refundPolicy}
                    </p>
                    <p className="mt-2 text-sm">
                      Ketentuan yang ditampilkan akan disimpan pada order Anda.
                    </p>
                  </section>
                </ActionForm>
              ) : (
                <p>
                  Paket pembayaran belum dibuka. Draft Anda tetap tersimpan.
                </p>
              )}
            </div>
          )}
          {job.status === "REVISION_REQUIRED" && (
            <ActionForm
              action={submitReviewAction.bind(null, id)}
              className="panel"
              label="Kirim ulang untuk review"
            />
          )}
          {job.status === "DRAFT" && !job.order && (
            <ActionForm
              action={deleteDraftAction.bind(null, id)}
              label="Hapus draft"
              className="panel"
              destructive
            >
              <Check
                name="confirmDelete"
                required
                label="Saya memahami draft ini akan dihapus permanen."
              />
            </ActionForm>
          )}
          <div className="panel">
            <h2 className="text-xl font-bold">Catatan moderasi</h2>
            {job.moderationReviews.length ? (
              job.moderationReviews.map((r) => (
                <div
                  key={r.id}
                  className="mt-4 border-t border-[var(--line)] pt-4"
                >
                  <p className="font-bold">{r.decision}</p>
                  <p className="prose-block text-sm">
                    {r.notes || "Lowongan disetujui."}
                  </p>
                </div>
              ))
            ) : (
              <p className="mt-3 text-sm">Belum ada keputusan moderasi.</p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
