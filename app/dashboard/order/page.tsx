import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
export default async function OrdersPage() {
  const user = await requireUser("EMPLOYER");
  const orders = await db.order.findMany({
    where: { employer: { userId: user.id } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { job: true },
  });
  return (
    <main className="shell py-12">
      <h1 className="mb-8 text-3xl font-black">Riwayat pembayaran</h1>
      <div className="space-y-4">
        {orders.map((o) => (
          <article className="panel" key={o.id}>
            <h2 className="text-xl font-bold">
              <Link href={`/dashboard/order/${o.id}`} className="underline">
                {o.job.title}
              </Link>
            </h2>
            <p className="mt-2">
              Rp{o.priceSnapshot.toLocaleString("id-ID")} ·{" "}
              {o.durationDaysSnapshot} hari · {o.status}
            </p>
          </article>
        ))}
        {!orders.length && <p className="panel">Belum ada order.</p>}
      </div>
    </main>
  );
}
