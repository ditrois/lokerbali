import Link from "next/link";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";

export default async function EmployersPage() {
  const plans = await db.postingPlan.findMany({
    where: { active: true },
    orderBy: { price: "asc" },
  });
  const steps = [
    "Buat profil perusahaan",
    "Tulis dan pratinjau lowongan",
    "Pilih paket dan kirim pembayaran",
    "Moderasi dan publikasi",
    "Distribusi sosial otomatis",
  ];
  return (
    <main>
      <section className="bg-[var(--ink)] py-20 text-white">
        <div className="shell">
          <p className="font-bold text-[var(--lime)]">Rekrut lebih efektif</p>
          <h1 className="mt-3 max-w-4xl text-5xl font-black">
            Satu lowongan, jangkauan ke talenta Bali di banyak kanal.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-white/80">
            Setiap lowongan diperiksa sebelum tayang. Paket, durasi, dan fitur
            dikelola secara transparan.
          </p>
          <Link
            href="/dashboard"
            className="cta-lime mt-8 inline-block rounded-full bg-[var(--lime)] px-7 py-4 font-bold"
          >
            Mulai pasang lowongan
          </Link>
        </div>
      </section>
      <section className="shell py-20">
        <h2 className="text-3xl font-black">Cara kerjanya</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-5">
          {steps.map((step, index) => (
            <div key={step} className="rounded-3xl bg-[var(--cream)] p-6">
              <span className="text-sm font-black text-[var(--green)]">
                0{index + 1}
              </span>
              <p className="mt-5 font-bold">{step}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="shell pb-12">
        <h2 className="mb-7 text-3xl font-black">Paket posting lowongan</h2>
        <div className="grid gap-5 md:grid-cols-3">
          {plans.map((plan) => (
            <article className="panel" key={plan.id}>
              <h3 className="text-xl font-bold">{plan.name}</h3>
              <p className="my-4 text-3xl font-black">
                Rp{plan.price.toLocaleString("id-ID")}
              </p>
              <p>{plan.durationDays} hari tayang</p>
              <p className="my-4">{plan.description}</p>
              <ul className="list-disc space-y-2 pl-5">
                {plan.benefits.map((benefit) => (
                  <li key={benefit}>{benefit}</li>
                ))}
              </ul>
              <Link
                href="/dashboard/lowongan/baru"
                className="mt-6 inline-block font-bold text-[var(--green)] underline"
              >
                Pilih paket {plan.name}
              </Link>
            </article>
          ))}
        </div>
        {!plans.length && (
          <p className="panel">
            Paket komersial sedang disiapkan. Anda tetap dapat membuat akun dan
            menyimpan draft lowongan.
          </p>
        )}
      </section>
    </main>
  );
}
