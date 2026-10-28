import Link from "next/link";
import { notFound } from "next/navigation";
import type { PostingPlan } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { siteSettings } from "@/lib/marketplace";
import { imagePlatforms } from "@/lib/social/zernio";
import { ActionForm } from "@/components/action-form";
import { Check, Field, Select, Textarea } from "@/components/fields";
import {
  adminJobReviewAction,
  autopostRetryAction,
  catalogueAction,
  channelAction,
  companyReviewAction,
  gatewayReconcileAction,
  paymentReviewAction,
  planAction,
  publishAction,
  reportResolutionAction,
  settingsAction,
  suspensionAction,
  scheduleAction,
  disableChannelAction,
  reopenOrderAction,
  holdAction,
  reconcileResultAction,
} from "@/app/actions";

const titles: Record<string, string> = {
  "": "Ringkasan operasional",
  lowongan: "Moderasi lowongan",
  pembayaran: "Verifikasi pembayaran",
  perusahaan: "Verifikasi perusahaan",
  akun: "Kelola akun",
  paket: "Paket posting",
  katalog: "Wilayah dan kategori",
  kanal: "Kanal sosial",
  antrean: "Antrean pengiriman",
  laporan: "Laporan lowongan",
  audit: "Audit log",
  metrik: "Funnel produk",
  data: "Permintaan hak data",
  pengaturan: "Pengaturan produk",
};
function PlanForm({ plan }: { plan?: PostingPlan }) {
  return (
    <ActionForm
      action={planAction.bind(null, plan?.id ?? null)}
      label={plan ? "Simpan paket" : "Buat paket"}
      className="panel"
    >
      <h2 className="text-xl font-bold">{plan?.name ?? "Paket baru"}</h2>
      <Field
        name="name"
        label="Nama paket"
        required
        defaultValue={plan?.name}
        maxLength={100}
      />
      <Field
        name="price"
        label="Harga (IDR)"
        type="number"
        required
        min={1}
        max={2147483647}
        defaultValue={plan?.price}
      />
      <Field
        name="durationDays"
        label="Durasi (hari)"
        type="number"
        required
        min={1}
        max={365}
        defaultValue={plan?.durationDays}
      />
      <Textarea
        name="description"
        label="Deskripsi paket"
        maxLength={500}
        defaultValue={plan?.description}
      />
      <Textarea
        name="benefits"
        label="Benefit (satu per baris)"
        defaultValue={plan?.benefits.join("\n")}
      />
      <Check
        name="active"
        label="Aktif dan tersedia untuk checkout"
        defaultChecked={plan?.active ?? false}
      />
      <Check
        name="featured"
        label="Tandai sebagai unggulan"
        defaultChecked={plan?.featured}
      />
      <Check
        name="urgent"
        label="Tandai sebagai mendesak"
        defaultChecked={plan?.urgent}
      />
    </ActionForm>
  );
}

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  await requireUser("ADMIN");
  const { section = [] } = await params;
  const filters = await searchParams;
  const name = section[0] ?? "";
  if (
    !(name in titles) ||
    section.length > 2 ||
    (section[1] && name !== "lowongan")
  )
    notFound();
  const page = Math.max(
    1,
    Math.min(1000, Math.floor(Number(filters.page)) || 1),
  );
  const pagination = { take: 30, skip: (page - 1) * 30 };
  let content: React.ReactNode;
  if (name === "") {
    const [jobs, payments, companies, reports, failed] = await Promise.all([
      db.job.count({ where: { status: "UNDER_REVIEW" } }),
      db.payment.count({ where: { status: "PENDING", provider: "MANUAL" } }),
      db.company.count({ where: { verifiedAt: null } }),
      db.jobReport.count({ where: { resolvedAt: null } }),
      db.autopostJob.count({
        where: { status: { in: ["FAILED", "PARTIAL"] } },
      }),
    ]);
    content = (
      <>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Review lowongan", jobs],
            ["Pembayaran", payments],
            ["Verifikasi perusahaan", companies],
            ["Laporan terbuka", reports],
            ["Autopost perlu perhatian", failed],
          ].map(([label, count]) => (
            <div key={label} className="panel">
              <dt>{label}</dt>
              <dd className="mt-3 text-4xl font-black">{count}</dd>
            </div>
          ))}
        </dl>
        <section className="panel mt-8">
          <h2 className="text-xl font-bold">Konfigurasi layanan</h2>
          <p className="my-3">
            Status ini menunjukkan konfigurasi, bukan bukti bahwa koneksi live
            sudah teruji.
          </p>
          <ul className="space-y-2">
            {[
              ["Resend", !!process.env.RESEND_API_KEY],
              [
                "Cloudinary",
                !!process.env.CLOUDINARY_URL &&
                  !process.env.CLOUDINARY_URL.includes("key:secret"),
              ],
              ["Zernio", !!process.env.ZERNIO_API_KEY],
              ["Midtrans", !!process.env.MIDTRANS_SERVER_KEY],
              ["Cron", (process.env.CRON_SECRET?.length ?? 0) >= 32],
            ].map(([label, ready]) => (
              <li key={String(label)}>
                {label}: {ready ? "dikonfigurasi" : "belum dikonfigurasi"}
              </li>
            ))}
          </ul>
        </section>
      </>
    );
  } else if (name === "lowongan" && section[1]) {
    const job = await db.job.findUnique({
      where: { id: section[1] },
      include: {
        employer: { include: { company: true } },
        order: true,
        moderationReviews: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!job) notFound();
    content = (
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <article className="panel">
          <p>
            {job.employer.company?.name} · {job.region} · {job.status}
          </p>
          <h2 className="my-5 text-3xl font-black">{job.title}</h2>
          <p className="my-4">{job.summary}</p>
          <h3 className="text-xl font-bold">Deskripsi</h3>
          <p className="prose-block my-4">{job.description}</p>
          <h3 className="text-xl font-bold">Kualifikasi</h3>
          <p className="prose-block my-4">{job.qualifications}</p>
          <p>Metode: {job.applicationMethod}</p>
          <p className="break-all">
            Tujuan: {job.applicationTarget || "Formulir internal"}
          </p>
          <p className="mt-4">
            Pembayaran: {job.order?.status ?? "Belum ada order"}
          </p>
        </article>
        <aside className="space-y-5">
          <ActionForm
            action={adminJobReviewAction.bind(null, job.id)}
            className="panel"
            label="Simpan keputusan"
          >
            <h2 className="text-xl font-bold">Keputusan moderasi</h2>
            <input type="hidden" name="revision" value={job.revision} />
            <Select label="Keputusan" name="decision">
              <option value="APPROVE">Setujui versi ini</option>
              <option value="REVISION">Minta revisi</option>
              <option value="REJECT">Tolak</option>
            </Select>
            <Textarea
              name="notes"
              label="Catatan untuk employer"
              maxLength={3000}
            />
          </ActionForm>
          {job.status === "SCHEDULED" && (
            <ActionForm
              action={publishAction.bind(null, job.id)}
              className="panel"
              label="Terbitkan lowongan"
            >
              <p>
                Pembayaran, versi konten, dan status perusahaan diperiksa
                kembali saat publikasi.
              </p>
            </ActionForm>
          )}
          {job.status === "SCHEDULED" && (
            <ActionForm
              action={scheduleAction.bind(null, job.id)}
              className="panel"
              label="Jadwalkan publikasi"
            >
              <Field
                label="Waktu publikasi (WITA)"
                name="when"
                type="datetime-local"
                required
              />
              <p>
                Jadwal saat ini:{" "}
                {job.scheduledFor?.toISOString() ?? "Belum dijadwalkan"}
              </p>
              {job.scheduleError && (
                <p role="status">
                  Periksa persyaratan publikasi sebelum jadwal dapat diproses.
                </p>
              )}
            </ActionForm>
          )}
          <section className="panel">
            <h2 className="text-xl font-bold">Riwayat</h2>
            {job.moderationReviews.map((r) => (
              <p className="mt-3" key={r.id}>
                {r.decision} (versi {r.revision}): {r.notes}
              </p>
            ))}
          </section>
        </aside>
      </div>
    );
  } else if (name === "lowongan") {
    const jobs = await db.job.findMany({
      ...pagination,
      orderBy: { updatedAt: "desc" },
      include: { employer: { include: { company: true } } },
    });
    content = (
      <div className="space-y-4">
        {jobs.map((job) => (
          <article className="panel" key={job.id}>
            <h2 className="text-xl font-bold">
              <Link className="underline" href={`/admin/lowongan/${job.id}`}>
                {job.title}
              </Link>
            </h2>
            <p className="mt-2">
              {job.employer.company?.name} · {job.status}
            </p>
          </article>
        ))}
        {!jobs.length && <p className="panel">Belum ada lowongan.</p>}
      </div>
    );
  } else if (name === "pembayaran") {
    const [payments, gatewayOrders] = await Promise.all([
      db.payment.findMany({
        ...pagination,
        where: { provider: "MANUAL" },
        orderBy: { createdAt: "desc" },
        include: { order: { include: { job: true } } },
      }),
      db.order.findMany({
        where: {
          OR: [{ gatewayOrderId: { not: null } }, { status: "EXPIRED" }],
        },
        take: 30,
        orderBy: { createdAt: "desc" },
        include: { job: true },
      }),
    ]);
    content = (
      <>
        <div className="grid gap-5 md:grid-cols-2">
          {payments.map((p) => (
            <article key={p.id} className="panel">
              <h2 className="text-xl font-bold">{p.order.job.title}</h2>
              <p className="my-3">
                Rp{p.order.priceSnapshot.toLocaleString("id-ID")} · {p.status}
              </p>
              {p.evidenceAssetId && (
                <Link
                  className="mb-5 inline-block font-bold underline"
                  href={`/api/media/${p.evidenceAssetId}`}
                >
                  Lihat bukti pembayaran
                </Link>
              )}
              {p.status === "PENDING" && (
                <ActionForm
                  action={paymentReviewAction.bind(null, p.id)}
                  label="Simpan verifikasi"
                >
                  <Select label="Keputusan pembayaran" name="decision">
                    <option value="APPROVE">Setujui pembayaran</option>
                    <option value="REJECT">Tolak bukti pembayaran</option>
                  </Select>
                  <Textarea
                    name="reason"
                    label="Catatan / alasan penolakan"
                    maxLength={1000}
                  />
                </ActionForm>
              )}
            </article>
          ))}
        </div>
        <h2 className="my-7 text-2xl font-bold">Invoice gateway</h2>
        <div className="space-y-4">
          {gatewayOrders.map((o) => (
            <ActionForm
              key={o.id}
              action={
                o.gatewayOrderId
                  ? gatewayReconcileAction.bind(null, o.id)
                  : reopenOrderAction.bind(null, o.id)
              }
              label={
                o.gatewayOrderId
                  ? "Periksa status gateway"
                  : "Buka kembali invoice manual"
              }
              className="panel"
            >
              <h3 className="font-bold">{o.job.title}</h3>
              <p>
                {o.status} · Gateway {o.gatewayStatus}
              </p>
              {o.gatewayOrderId && (
                <Check
                  name="manualFallback"
                  label="Batalkan invoice yang belum dibayar dan buka fallback manual setelah provider mengonfirmasi"
                />
              )}
            </ActionForm>
          ))}
        </div>
      </>
    );
  } else if (name === "perusahaan") {
    const companies = await db.company.findMany({
      ...pagination,
      orderBy: { updatedAt: "desc" },
    });
    content = (
      <div className="grid gap-5 md:grid-cols-2">
        {companies.map((c) => (
          <ActionForm
            key={c.id}
            action={companyReviewAction.bind(null, c.id)}
            label="Simpan verifikasi perusahaan"
            className="panel"
          >
            <h2 className="text-xl font-bold">{c.name}</h2>
            <p>{c.legalName}</p>
            <p>
              {c.email} · {c.phone}
            </p>
            <p>{c.address}</p>
            <p className="prose-block">{c.description}</p>
            {c.website && (
              <a href={c.website} rel="noreferrer" className="underline">
                Website perusahaan
              </a>
            )}
            <Check
              name="verified"
              label="Perusahaan terverifikasi"
              defaultChecked={!!c.verifiedAt}
            />
            <Check
              name="active"
              label="Perusahaan aktif"
              defaultChecked={c.active}
            />
          </ActionForm>
        ))}
      </div>
    );
  } else if (name === "akun") {
    const users = await db.user.findMany({
      ...pagination,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        suspendedAt: true,
        closedAt: true,
        emailVerifiedAt: true,
      },
    });
    content = (
      <div className="grid gap-5 md:grid-cols-2">
        {users.map((u) => (
          <ActionForm
            key={u.id}
            action={suspensionAction.bind(null, u.id)}
            label="Perbarui status akun"
            className="panel"
          >
            <h2 className="font-bold">{u.name || u.email}</h2>
            <p>
              {u.email} · {u.role}
            </p>
            <p>
              {u.closedAt
                ? "Akun ditutup"
                : u.emailVerifiedAt
                  ? "Email terverifikasi"
                  : "Belum verifikasi email"}
            </p>
            <Check
              name="suspended"
              label="Tangguhkan akun dan cabut seluruh sesi"
              defaultChecked={!!u.suspendedAt}
            />
          </ActionForm>
        ))}
      </div>
    );
  } else if (name === "paket") {
    const plans = await db.postingPlan.findMany({ orderBy: { price: "asc" } });
    content = (
      <>
        <p className="mb-6">
          Harga dan durasi baru berlaku untuk order berikutnya. Order lama
          mempertahankan snapshot saat checkout.
        </p>
        <div className="grid items-start gap-5 md:grid-cols-2">
          {plans.map((plan) => (
            <PlanForm key={plan.id} plan={plan} />
          ))}
          <PlanForm />
        </div>
      </>
    );
  } else if (name === "katalog") {
    const [regions, categories] = await Promise.all([
      db.baliRegion.findMany({ orderBy: { name: "asc" } }),
      db.jobCategory.findMany({ orderBy: { name: "asc" } }),
    ]);
    content = (
      <div className="grid items-start gap-5 md:grid-cols-2">
        {(
          [
            ["region", regions],
            ["category", categories],
          ] as const
        ).map(([type, rows]) => (
          <section key={type} className="space-y-4">
            <h2 className="text-xl font-bold">
              {type === "region" ? "Wilayah" : "Kategori"}
            </h2>
            {[...rows, { id: "", name: "", slug: "", active: true }].map(
              (row) => (
                <ActionForm
                  key={row.id}
                  action={catalogueAction.bind(null, type, row.id || null)}
                  className="panel"
                  label={row.id ? "Simpan katalog" : "Tambahkan katalog"}
                >
                  <Field
                    label="Nama"
                    name="name"
                    required
                    defaultValue={row.name}
                    maxLength={100}
                  />
                  <Field
                    label="Slug"
                    name="slug"
                    required
                    defaultValue={row.slug}
                    pattern="[a-z0-9-]{2,100}"
                  />
                  {type === "category" && (
                    <Check
                      name="active"
                      label="Kategori aktif"
                      defaultChecked={
                        "active" in row ? Boolean(row.active) : true
                      }
                    />
                  )}
                </ActionForm>
              ),
            )}
          </section>
        ))}
      </div>
    );
  } else if (name === "kanal") {
    const channels = await db.socialChannel.findMany({
      orderBy: { name: "asc" },
    });
    content = (
      <>
        <div className="mb-6 flex flex-wrap gap-3">
          {channels
            .filter((c) => c.active)
            .map((c) => (
              <ActionForm
                key={c.id}
                action={disableChannelAction.bind(null, c.id)}
                label={`Nonaktifkan ${c.name}`}
                destructive
              />
            ))}
        </div>
        <p className="mb-6">
          Kanal aktif diverifikasi melalui daftar akun Zernio. Hanya format
          gambar yang didukung adapter yang dapat dipilih. Konfigurasi akun
          tidak pernah diminta dari employer.
        </p>
        <div className="grid items-start gap-5 md:grid-cols-2">
          {[
            ...channels,
            {
              id: "",
              key: "",
              name: "",
              accountId: "",
              platform: "instagram",
              active: false,
            },
          ].map((c) => (
            <ActionForm
              key={c.id}
              action={channelAction.bind(null, c.id || null)}
              label="Verifikasi dan simpan kanal"
              className="panel"
            >
              <Field
                label="Nama kanal"
                name="name"
                required
                defaultValue={c.name}
              />
              <Field
                label="Kunci kanal"
                name="key"
                required
                defaultValue={c.key}
                pattern="[a-z][a-z0-9_-]{0,49}"
              />
              <Field
                label="ID akun Zernio"
                name="accountId"
                required
                defaultValue={c.accountId ?? ""}
              />
              <Select
                label="Platform"
                name="platform"
                defaultValue={c.platform ?? "instagram"}
              >
                {imagePlatforms.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
              <Check
                label="Kanal aktif untuk publikasi berikutnya"
                name="active"
                defaultChecked={c.active}
              />
            </ActionForm>
          ))}
        </div>
      </>
    );
  } else if (name === "antrean") {
    const [jobs, emails] = await Promise.all([
      db.autopostJob.findMany({
        ...pagination,
        orderBy: { createdAt: "desc" },
        include: {
          job: { select: { title: true } },
          results: { include: { channel: true } },
        },
      }),
      db.emailDelivery.findMany({
        take: 30,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          event: true,
          status: true,
          attempts: true,
          lastError: true,
        },
      }),
    ]);
    content = (
      <>
        <div className="space-y-4">
          {jobs.map((task) => (
            <article className="panel" key={task.id}>
              <h2 className="text-xl font-bold">
                {task.job.title} · versi publikasi {task.publicationVersion}
              </h2>
              <p className="my-3">
                {task.status} · {task.attempts} percobaan
              </p>
              <ul className="mb-5 space-y-3">
                {task.results.map((r) => (
                  <li key={r.id}>
                    {r.channel.name}: {r.status} {r.error && `(${r.error})`}
                    {r.externalUrl && (
                      <a
                        className="ml-3 underline"
                        href={r.externalUrl}
                        rel="noreferrer"
                      >
                        Lihat posting
                      </a>
                    )}
                    {r.requiresReconciliation && (
                      <ActionForm
                        action={reconcileResultAction.bind(null, r.id)}
                        label="Cocokkan hasil provider"
                        className="mt-4"
                      >
                        <Field
                          name="postId"
                          label="ID post Zernio yang sudah diperiksa"
                          required
                          maxLength={200}
                        />
                        <Check
                          name="confirmResult"
                          required
                          label="Saya telah memeriksa bahwa post ini berasal dari publikasi dan akun tujuan yang benar."
                        />
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
              <ActionForm
                action={autopostRetryAction.bind(null, task.id)}
                label="Retry kanal gagal yang aman"
              />
            </article>
          ))}
        </div>
        <h2 className="my-7 text-2xl font-bold">Pengiriman email</h2>
        <ul className="panel space-y-3">
          {emails.map((email) => (
            <li key={email.id}>
              {email.event} · {email.status} · {email.attempts} percobaan{" "}
              {email.lastError && `(${email.lastError})`}
            </li>
          ))}
        </ul>
      </>
    );
  } else if (name === "laporan") {
    const reports = await db.jobReport.findMany({
      ...pagination,
      orderBy: { createdAt: "desc" },
      include: { job: { select: { title: true } } },
    });
    content = (
      <div className="space-y-4">
        {reports.map((r) => (
          <article key={r.id} className="panel">
            <h2 className="font-bold">
              {r.job.title} · {r.reason}
            </h2>
            <p className="prose-block my-4">{r.details}</p>
            {r.resolvedAt ? (
              <p>Selesai: {r.resolution}</p>
            ) : (
              <ActionForm
                action={reportResolutionAction.bind(null, r.id)}
                label="Selesaikan laporan"
              >
                <Textarea
                  label="Catatan penyelesaian"
                  name="notes"
                  required
                  minLength={5}
                  maxLength={2000}
                />
                <Check
                  name="takedown"
                  label="Tarik lowongan dan hentikan lamaran baru"
                />
              </ActionForm>
            )}
          </article>
        ))}
      </div>
    );
  } else if (name === "audit") {
    const term = (typeof filters.q === "string" ? filters.q : "").slice(0, 100);
    const logs = await db.auditLog.findMany({
      ...pagination,
      where: term
        ? {
            OR: [
              { action: { contains: term, mode: "insensitive" } },
              { entityId: { contains: term } },
              { entityType: { contains: term, mode: "insensitive" } },
            ],
          }
        : {},
      orderBy: { createdAt: "desc" },
    });
    content = (
      <>
        <form className="mb-6 flex gap-4">
          <Field
            name="q"
            label="Cari aksi atau ID entitas"
            defaultValue={term}
          />
          <button className="font-bold underline">Cari audit</button>
        </form>
        <div className="space-y-3">
          {logs.map((log) => (
            <article className="panel break-all text-sm" key={log.id}>
              <h2 className="font-bold">{log.action}</h2>
              <p>
                {log.entityType} · {log.entityId}
              </p>
              <p>
                {log.createdAt.toISOString()} · Actor {log.actorId ?? "system"}
              </p>
            </article>
          ))}
        </div>
      </>
    );
  } else if (name === "metrik") {
    const metrics = await db.funnelMetric.groupBy({
      by: ["event"],
      where: { day: { gte: new Date(new Date().getTime() - 30 * 86_400_000) } },
      _sum: { count: true },
    });
    const sources = await db.funnelMetric.groupBy({
      by: ["source", "medium", "campaign"],
      where: {
        day: { gte: new Date(new Date().getTime() - 30 * 86_400_000) },
        event: { in: ["search", "detail", "apply"] },
      },
      _sum: { count: true },
    });
    content = (
      <>
        <p className="mb-6">
          30 hari terakhir (UTC). Pencarian, detail, dan klik lamaran hanya
          dihitung setelah consent analitik. Pembayaran dan publikasi adalah
          total operasional tanpa identitas pengguna. Ini adalah jumlah event,
          bukan pengguna unik atau conversion cohort.
        </p>
        <dl className="grid gap-4 sm:grid-cols-4">
          {[
            "search",
            "detail",
            "apply",
            "application",
            "checkout",
            "payment",
            "publish",
            "autopost",
          ].map((event) => (
            <div className="panel" key={event}>
              <dt>{event}</dt>
              <dd className="mt-2 text-3xl font-bold">
                {metrics.find((m) => m.event === event)?._sum.count ?? 0}
              </dd>
            </div>
          ))}
        </dl>
        <h2 className="my-6 text-xl font-bold">
          Sumber / UTM (consented events)
        </h2>
        <ul className="panel space-y-2">
          {sources.map((s, i) => (
            <li key={i}>
              {s.source || "direct"} / {s.medium || "none"} /{" "}
              {s.campaign || "none"}: {s._sum.count}
            </li>
          ))}
        </ul>
      </>
    );
  } else if (name === "data") {
    const requests = await db.dataRequest.findMany({
      ...pagination,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        kind: true,
        status: true,
        createdAt: true,
        completedAt: true,
      },
    });
    const holds = [
      ...(
        await db.jobApplication.findMany({
          ...pagination,
          where: { anonymizedAt: null },
          select: {
            id: true,
            name: true,
            retentionHold: true,
            job: { select: { title: true } },
          },
        })
      ).map((a) => ({
        id: a.id,
        label: `${a.name} — ${a.job.title}`,
        entity: "APPLICATION" as const,
        hold: a.retentionHold,
      })),
      ...(
        await db.payment.findMany({
          ...pagination,
          where: { evidencePurgedAt: null },
          select: {
            id: true,
            retentionHold: true,
            order: { select: { job: { select: { title: true } } } },
          },
        })
      ).map((p) => ({
        id: p.id,
        label: `Bukti pembayaran — ${p.order.job.title}`,
        entity: "PAYMENT" as const,
        hold: p.retentionHold,
      })),
      ...(
        await db.user.findMany({
          ...pagination,
          where: { anonymizedAt: null },
          select: { id: true, name: true, email: true, retentionHold: true },
        })
      ).map((u) => ({
        id: u.id,
        label: `Akun — ${u.name || u.email}`,
        entity: "USER" as const,
        hold: u.retentionHold,
      })),
    ];
    content = (
      <>
        <p className="mb-5">
          Permintaan dikonfirmasi melalui email pemilik data. Data kontak dan
          token tidak ditampilkan pada antrean operasional ini.
        </p>
        <ul className="panel space-y-3">
          {requests.map((r) => (
            <li key={r.id}>
              {r.kind} · {r.status} · {r.createdAt.toISOString()}
            </li>
          ))}
        </ul>
        <h2 className="my-6 text-2xl font-bold">
          Penahanan hukum dan keamanan
        </h2>
        <div className="grid gap-5 md:grid-cols-2">
          {holds.map((item) => (
            <ActionForm
              key={`${item.entity}:${item.id}`}
              action={holdAction.bind(null, item.entity, item.id)}
              className="panel"
              label="Perbarui penahanan data"
            >
              <h3 className="font-bold">{item.label}</h3>
              <Check
                name="hold"
                label="Tahan penghapusan otomatis untuk data ini"
                defaultChecked={item.hold}
              />
              <Select
                name="reason"
                label="Alasan penahanan / pelepasan"
                defaultValue={item.hold ? "LEGAL_DISPUTE" : "RESOLVED"}
              >
                <option value="LEGAL_DISPUTE">Sengketa hukum aktif</option>
                <option value="SECURITY_INVESTIGATION">
                  Investigasi keamanan aktif
                </option>
                <option value="RESOLVED">
                  Kewajiban selesai; lepaskan penahanan
                </option>
              </Select>
            </ActionForm>
          ))}
        </div>
      </>
    );
  } else {
    const settings = await siteSettings(db);
    content = (
      <ActionForm
        action={settingsAction}
        label="Simpan pengaturan"
        className="panel max-w-3xl"
      >
        <Field
          name="contactEmail"
          label="Email operasional / laporan scam"
          type="email"
          required
          defaultValue={settings.contactEmail}
        />
        <Textarea
          label="Instruksi transfer / QRIS manual"
          name="manualPaymentInstructions"
          defaultValue={settings.manualPaymentInstructions}
          maxLength={3000}
        />
        <Select
          name="defaultApplicationMethod"
          label="Metode lamaran default"
          defaultValue={settings.defaultApplicationMethod}
        >
          <option value="INTERNAL">Formulir LokerBali</option>
          <option value="WHATSAPP">WhatsApp</option>
          <option value="EMAIL">Email</option>
          <option value="EXTERNAL">Website eksternal</option>
        </Select>
        <Textarea
          label="Ketentuan pengembalian dana yang disetujui"
          name="refundPolicy"
          defaultValue={settings.refundPolicy}
          maxLength={10_000}
          aria-describedby="refund-policy-help"
        />
        <p id="refund-policy-help" className="text-sm">
          Biarkan kosong selama kebijakan belum diputuskan. Checkout memerlukan
          ketentuan ini; perubahan hanya berlaku untuk order baru.
        </p>
        <Check
          label="Perusahaan wajib diverifikasi sebelum checkout dan publikasi"
          name="requireCompanyVerification"
          defaultChecked={settings.requireCompanyVerification}
        />
        <Check
          label="Kisaran gaji wajib diisi"
          name="requireSalary"
          defaultChecked={settings.requireSalary}
        />
        <Check
          label="Buka checkout untuk employer"
          name="checkoutEnabled"
          defaultChecked={settings.checkoutEnabled}
        />
        <p className="text-sm">
          Aktifkan checkout setelah harga paket, ketentuan pengembalian dana,
          kontak, serta instruksi pembayaran atau gateway telah dikonfigurasi
          dan disetujui.
        </p>
      </ActionForm>
    );
  }
  return (
    <main className="shell py-12">
      <h1 className="mb-8 text-3xl font-black">{titles[name]}</h1>
      {content}
      {[
        "lowongan",
        "pembayaran",
        "perusahaan",
        "akun",
        "antrean",
        "laporan",
        "audit",
        "data",
      ].includes(name) &&
        !section[1] && (
          <nav className="mt-9 flex gap-6" aria-label="Halaman operasional">
            {page > 1 && (
              <Link
                className="underline"
                href={`?page=${page - 1}&q=${encodeURIComponent(filters.q ?? "")}`}
              >
                Sebelumnya
              </Link>
            )}
            <span>Halaman {page}</span>
            <Link
              className="underline"
              href={`?page=${page + 1}&q=${encodeURIComponent(filters.q ?? "")}`}
            >
              Berikutnya
            </Link>
          </nav>
        )}
    </main>
  );
}
