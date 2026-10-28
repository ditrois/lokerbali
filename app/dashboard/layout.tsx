import Link from "next/link";
import { requireUser } from "@/lib/session";
import { logoutAction } from "../actions";
export const metadata = {
  title: "Dashboard perusahaan",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser("EMPLOYER");
  return (
    <>
      <nav
        className="shell flex flex-wrap items-center gap-5 border-b border-[var(--line)] py-5 text-sm font-bold"
        aria-label="Dashboard perusahaan"
      >
        <Link href="/dashboard">Lowongan</Link>
        <Link href="/dashboard/perusahaan">Profil perusahaan</Link>
        <Link href="/dashboard/order">Pembayaran</Link>
        <Link href="/dashboard/kandidat">Kandidat</Link>
        <Link href="/hak-data">Hak data</Link>
        <form action={logoutAction} className="ml-auto">
          <button type="submit" className="underline">
            Keluar
          </button>
        </form>
      </nav>
      {children}
    </>
  );
}
