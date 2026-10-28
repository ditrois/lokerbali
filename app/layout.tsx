import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsConsent } from "@/components/analytics-consent";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "LokerBali — Lowongan kerja terpercaya di Bali",
    template: "%s | LokerBali",
  },
  description:
    "Cari lowongan kerja terverifikasi di seluruh Bali atau pasang lowongan perusahaan Anda.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        <a href="#main-content" className="skip-link">
          Lewati ke konten utama
        </a>
        <header className="border-b border-[var(--line)] bg-white/95">
          <div className="shell flex h-18 items-center justify-between">
            <Link
              href="/"
              aria-label="LokerBali, halaman utama"
              className="text-xl font-black tracking-tight"
            >
              LOKER<span className="text-[var(--green)]">BALI</span>
            </Link>
            <nav
              aria-label="Navigasi utama"
              className="flex items-center gap-3 text-sm font-semibold sm:gap-5"
            >
              <Link href="/masuk">Masuk</Link>
              <Link href="/lowongan" className="hidden sm:inline">
                Cari lowongan
              </Link>
              <Link href="/perusahaan" className="hidden md:inline">
                Untuk perusahaan
              </Link>
              <Link
                href="/dashboard"
                className="pill bg-[var(--ink)] px-5 py-3 text-white"
              >
                Pasang lowongan
              </Link>
            </nav>
          </div>
        </header>
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
        <footer className="mt-20 border-t border-[var(--line)] py-10 text-sm text-[var(--muted)]">
          <div className="shell flex flex-wrap justify-between gap-6">
            <div>
              <p>© 2026 LokerBali</p>
              <p className="mt-2">
                Lowongan Bali yang jelas, aman, dan mudah ditemukan.
              </p>
              <AnalyticsConsent />
            </div>
            <nav
              aria-label="Informasi hukum"
              className="flex flex-wrap items-start gap-5 font-semibold"
            >
              <Link href="/privasi">Privasi</Link>
              <Link href="/ketentuan">Ketentuan</Link>
              <Link href="/hak-data">Hak data</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
