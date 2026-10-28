import Link from "next/link";
import { requireUser } from "@/lib/session";
import { logoutAction } from "../actions";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Operasional",
  robots: { index: false, follow: false },
};
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser("ADMIN");
  const links = [
    ["", "Ringkasan"],
    ["lowongan", "Moderasi"],
    ["pembayaran", "Pembayaran"],
    ["perusahaan", "Perusahaan"],
    ["akun", "Akun"],
    ["paket", "Paket"],
    ["katalog", "Wilayah & kategori"],
    ["kanal", "Kanal sosial"],
    ["antrean", "Antrean"],
    ["laporan", "Laporan"],
    ["audit", "Audit"],
    ["metrik", "Funnel"],
    ["data", "Hak data"],
    ["pengaturan", "Pengaturan"],
  ];
  return (
    <>
      <nav
        className="shell flex flex-wrap gap-x-5 gap-y-3 border-b border-[var(--line)] py-5 text-sm font-bold"
        aria-label="Admin"
      >
        {links.map(([path, label]) => (
          <Link
            key={path}
            className="underline"
            href={`/admin${path ? `/${path}` : ""}`}
          >
            {label}
          </Link>
        ))}
        <form action={logoutAction} className="ml-auto">
          <button className="underline">Keluar</button>
        </form>
      </nav>
      {children}
    </>
  );
}
