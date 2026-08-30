import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LokerBali — Lowongan kerja terpercaya di Bali", template: "%s | LokerBali" },
  description: "Cari lowongan kerja terverifikasi di seluruh Bali atau pasang lowongan perusahaan Anda.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        <header className="border-b border-[var(--line)] bg-white/95">
          <div className="shell flex h-18 items-center justify-between">
            <Link href="/" className="text-xl font-black tracking-tight">LOKER<span className="text-[var(--green)]">BALI</span></Link>
            <nav className="flex items-center gap-5 text-sm font-semibold">
              <Link href="/lowongan">Cari lowongan</Link>
              <Link href="/perusahaan">Untuk perusahaan</Link>
              <Link href="/dashboard" className="pill bg-[var(--ink)] px-5 py-3 text-white">Pasang lowongan</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="mt-20 border-t border-[var(--line)] py-10 text-sm text-[var(--muted)]">
          <div className="shell flex flex-wrap justify-between gap-4"><p>© 2026 LokerBali</p><p>Lowongan Bali yang jelas, aman, dan mudah ditemukan.</p></div>
        </footer>
      </body>
    </html>
  );
}
