import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Ketentuan Layanan",
  description: "Ketentuan penggunaan marketplace lowongan LokerBali.",
};

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Aturan layanan"
      title="Ketentuan Layanan"
      updatedAt="28 Oktober 2026"
    >
      <LegalSection title="Peran LokerBali">
        <p>
          LokerBali menyediakan marketplace dan alat distribusi lowongan.
          Perusahaan bertanggung jawab atas kebenaran lowongan, proses seleksi,
          keputusan rekrutmen, dan kepatuhan ketenagakerjaan.
        </p>
      </LegalSection>
      <LegalSection title="Akun perusahaan">
        <p>
          Pengguna wajib memberikan informasi yang benar, menjaga keamanan akun,
          dan segera melaporkan akses tidak sah. LokerBali dapat meminta
          verifikasi identitas perusahaan sebelum publikasi.
        </p>
      </LegalSection>
      <LegalSection title="Lowongan yang dilarang">
        <p>
          Dilarang memungut biaya pendaftaran dari kandidat, membuat lowongan
          palsu atau menyesatkan, menyamarkan skema investasi, meminta data
          sensitif yang tidak relevan, atau memuat diskriminasi yang melanggar
          hukum.
        </p>
      </LegalSection>
      <LegalSection title="Moderasi dan takedown">
        <p>
          Lowongan dapat ditolak, diminta revisi, dinonaktifkan, atau dihapus
          bila melanggar aturan, dilaporkan secara kredibel, kedaluwarsa, atau
          membahayakan pengguna. Keputusan penting dicatat dalam audit log.
        </p>
      </LegalSection>
      <LegalSection title="Paket dan pembayaran">
        <p>
          Harga, durasi, dan benefit mengikuti snapshot order saat checkout.
          Publikasi hanya terjadi setelah pembayaran valid dan moderasi
          disetujui. Ketentuan pengembalian dana ditampilkan sebelum checkout
          dan disimpan pada order. Checkout dibuka setelah ketentuan tersebut
          ditetapkan.
        </p>
      </LegalSection>
      <LegalSection title="Distribusi sosial">
        <p>
          Publikasi dapat didistribusikan melalui kanal resmi LokerBali.
          Kegagalan satu kanal tidak membatalkan publikasi website; sistem dapat
          mencoba ulang tanpa menduplikasi kanal yang sudah berhasil.
        </p>
      </LegalSection>
      <LegalSection title="Batasan dan perubahan">
        <p>
          Layanan dapat berubah untuk keamanan, kepatuhan, atau peningkatan
          produk. Perubahan material pada ketentuan akan diberi tanggal versi
          baru dan, bila perlu, diberitahukan kepada pengguna.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
