import { ActionForm } from "@/components/action-form";
import { deleteDataAction } from "@/app/actions";
import { db } from "@/lib/db";
import { tokenHash } from "@/lib/security";
export const metadata = {
  title: "Konfirmasi hak data",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function ConfirmDataPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const token = (await searchParams).token ?? "";
  const request = /^[a-f0-9]{64}$/.test(token)
    ? await db.dataRequest.findUnique({
        where: { tokenHash: tokenHash(token) },
        select: { kind: true, status: true, expiresAt: true },
      })
    : null;
  return (
    <main className="shell max-w-2xl py-14">
      <h1 className="mb-6 text-3xl font-black">
        Konfirmasi permintaan hak data
      </h1>
      {request &&
      request.status === "PENDING" &&
      request.expiresAt &&
      request.expiresAt > new Date() ? (
        request.kind === "EXPORT" ? (
          <form action="/api/data-export" method="post" className="panel">
            <input type="hidden" name="token" value={token} />
            <p className="mb-5">
              Unduh salinan data Anda. Tautan ini hanya dapat digunakan satu
              kali.
            </p>
            <button className="pill bg-[var(--green)] px-6 py-3 font-bold text-white">
              Unduh data saya
            </button>
          </form>
        ) : (
          <ActionForm
            action={deleteDataAction}
            label="Konfirmasi penghapusan data"
            destructive
            className="panel"
          >
            <input type="hidden" name="token" value={token} />
            <p>
              Identitas lamaran Anda akan dihapus dan akun terkait ditutup.
              Bukti transaksi yang wajib disimpan tetap mengikuti kebijakan
              retensi. Tindakan ini tidak dapat dibatalkan.
            </p>
          </ActionForm>
        )
      ) : (
        <p className="panel">
          Tautan tidak valid, sudah digunakan, atau kedaluwarsa. Buat permintaan
          baru melalui halaman hak data.
        </p>
      )}
    </main>
  );
}
