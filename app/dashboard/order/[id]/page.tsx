import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { siteSettings } from "@/lib/marketplace";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/fields";
import { evidenceAction, invoiceAction } from "@/app/actions";
export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser("EMPLOYER");
  const { id } = await params;
  const order = await db.order.findFirst({
    where: { id, employer: { userId: user.id } },
    include: {
      job: true,
      plan: true,
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();
  const settings = await siteSettings(db);
  return (
    <main className="shell max-w-4xl py-12">
      <h1 className="text-3xl font-black">Pembayaran lowongan</h1>
      <p className="my-5">
        <Link href={`/dashboard/lowongan/${order.jobId}`} className="underline">
          {order.job.title}
        </Link>
      </p>
      <section className="panel">
        <h2 className="text-xl font-bold">
          {order.planNameSnapshot || order.plan.name}
        </h2>
        <p className="my-3 text-3xl font-black">
          Rp{order.priceSnapshot.toLocaleString("id-ID")}
        </p>
        <ul className="my-4 list-disc pl-5">
          {order.benefitsSnapshot.map((benefit) => (
            <li key={benefit}>{benefit}</li>
          ))}
        </ul>
        <p>
          {order.durationDaysSnapshot} hari · Status {order.status}
        </p>
        <p className="mt-3 text-sm">
          Harga dan durasi ini tetap mengikuti order saat dibuat.
        </p>
        <h3 className="mt-5 font-bold">
          Ketentuan pengembalian dana pada order
        </h3>
        <p className="prose-block mt-2 text-sm">
          {order.refundPolicySnapshot ||
            "Ketentuan belum tercatat pada order lama ini. Hubungi tim LokerBali untuk penjelasan."}
        </p>
      </section>
      {order.status === "PENDING" && (
        <div className="my-8 space-y-6">
          {process.env.MIDTRANS_SERVER_KEY && !order.manualFallbackEnabled && (
            <ActionForm
              action={invoiceAction.bind(null, id)}
              className="panel"
              label="Bayar dengan gateway"
            >
              <h2 className="text-xl font-bold">Pembayaran online</h2>
              <p>Anda akan diarahkan ke halaman pembayaran yang aman.</p>
            </ActionForm>
          )}
          {settings.manualPaymentInstructions &&
            (!order.gatewayOrderId || order.manualFallbackEnabled) && (
              <section className="panel">
                <h2 className="mb-4 text-xl font-bold">
                  Transfer / QRIS manual
                </h2>
                <p className="prose-block mb-6">
                  {settings.manualPaymentInstructions}
                </p>
                <ActionForm
                  action={evidenceAction.bind(null, id)}
                  label="Kirim bukti pembayaran"
                >
                  <Field
                    label="Bukti pembayaran"
                    name="evidence"
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    required
                    hint="JPG, PNG, atau PDF. Maksimal 5 MB; berkas hanya tersedia bagi Anda dan admin."
                  />
                </ActionForm>
              </section>
            )}
        </div>
      )}
      <section className="panel mt-8">
        <h2 className="text-xl font-bold">Riwayat verifikasi</h2>
        {order.payments.map((p) => (
          <div key={p.id} className="mt-4 border-t border-[var(--line)] pt-4">
            <p>
              {p.provider} · {p.status}
            </p>
            {p.decisionReason && <p className="mt-2">{p.decisionReason}</p>}
            {p.evidenceAssetId && (
              <Link
                href={`/api/media/${p.evidenceAssetId}`}
                className="mt-2 inline-block font-bold underline"
              >
                Lihat bukti pembayaran
              </Link>
            )}
          </div>
        ))}
        {!order.payments.length && (
          <p className="mt-4">Belum ada bukti atau konfirmasi pembayaran.</p>
        )}
      </section>
    </main>
  );
}
