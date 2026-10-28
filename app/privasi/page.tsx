import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { Contact } from "@/components/contact";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Cara LokerBali mengumpulkan, menggunakan, menyimpan, dan melindungi data pengguna.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Kepercayaan pengguna"
      title="Kebijakan Privasi"
      updatedAt="28 Oktober 2026"
    >
      <LegalSection title="Data yang kami proses">
        <p>
          Kami memproses data akun dan profil perusahaan, isi lowongan,
          informasi pembayaran dan bukti transaksi, data lamaran yang dipilih
          kandidat, laporan keamanan, serta data teknis minimum untuk menjaga
          layanan tetap aman.
        </p>
        <p>
          Jangan mengirim data yang tidak diperlukan, termasuk nomor identitas,
          informasi medis, atau informasi finansial kandidat.
        </p>
      </LegalSection>
      <LegalSection title="Tujuan pemrosesan">
        <p>
          Data digunakan untuk menyediakan akun dan lowongan, memproses
          pembayaran, melakukan moderasi dan pencegahan penipuan, meneruskan
          lamaran sesuai pilihan kandidat, mengirim pemberitahuan layanan, serta
          memenuhi kewajiban hukum yang berlaku.
        </p>
      </LegalSection>
      <LegalSection title="Persetujuan kandidat">
        <p>
          Sebelum form internal dikirim, kandidat harus memberikan persetujuan
          eksplisit untuk membagikan data lamaran kepada perusahaan yang
          tercantum. Persetujuan dicatat bersama versi kebijakan, tujuan, dan
          waktu pemberian. Persetujuan pemasaran harus terpisah dan tidak boleh
          menjadi syarat melamar.
        </p>
      </LegalSection>
      <LegalSection title="Penerima data">
        <p>
          Data dibagikan hanya kepada perusahaan tujuan lamaran dan penyedia
          layanan yang diperlukan untuk hosting, email, media, pembayaran,
          keamanan, atau distribusi sosial. Kami tidak menjual data pribadi
          kandidat.
        </p>
      </LegalSection>
      <LegalSection title="Cookies dan sesi">
        <p>
          Cookie sesi Auth.js dilindungi HttpOnly dan SameSite; sesi akun
          berlaku hingga 8 jam dan dapat dicabut saat reset password,
          penangguhan, atau penutupan akun. Cookie keamanan digunakan untuk
          mencegah CSRF.
        </p>
        <p>
          Analitik pencarian, detail, dan klik lamaran bersifat opsional. Cookie
          lb_analytics menyimpan pilihan Anda selama 180 hari; setelah
          diizinkan, lb_attribution menyimpan label sumber/medium/kampanye yang
          diizinkan selama satu jam. Anda dapat menarik persetujuan melalui
          tombol analitik di footer. Kami tidak menyimpan isi pencarian, email,
          nama, IP mentah, atau identitas lintas sesi dalam metrik funnel. Total
          event pembayaran/publikasi operasional dihitung tanpa identitas
          pengguna; agregat disimpan 90 hari.
        </p>
        <p>
          Isi email antrean dienkripsi. Penerima dan payload pengiriman
          dibersihkan setelah 30 hari, sedangkan penanda idempotensi tanpa isi
          email dipertahankan untuk mencegah pengiriman ganda.
        </p>
      </LegalSection>
      <LegalSection title="Penyimpanan dan penghapusan">
        <p>
          Data disimpan hanya selama diperlukan untuk tujuan layanan, keamanan,
          penyelesaian sengketa, dan kewajiban hukum. Jadwal operasional
          tersedia pada{" "}
          <Link className="font-bold underline" href="/hak-data">
            halaman hak data
          </Link>
          . Data yang tidak lagi diperlukan dihapus atau dianonimkan melalui job
          retensi yang diaudit.
        </p>
      </LegalSection>
      <LegalSection title="Keamanan dan insiden">
        <p>
          Kami membatasi akses berdasarkan peran, mencatat tindakan penting, dan
          tidak memasukkan password, token, bukti pembayaran, atau data kandidat
          ke log aplikasi. Insiden yang berdampak pada pengguna akan ditangani
          melalui prosedur respons insiden.
        </p>
      </LegalSection>
      <LegalSection title="Kontak">
        <Contact />
      </LegalSection>
    </LegalPage>
  );
}
