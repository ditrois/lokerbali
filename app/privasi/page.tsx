import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";

export const metadata: Metadata = { title: "Kebijakan Privasi", description: "Cara LokerBali mengumpulkan, menggunakan, menyimpan, dan melindungi data pengguna." };

export default function PrivacyPage() {
  return <LegalPage eyebrow="Kepercayaan pengguna" title="Kebijakan Privasi" updatedAt="30 Agustus 2026">
    <LegalSection title="Data yang kami proses"><p>Kami memproses data akun dan profil perusahaan, isi lowongan, informasi pembayaran dan bukti transaksi, data lamaran yang dipilih kandidat, laporan keamanan, serta data teknis minimum untuk menjaga layanan tetap aman.</p><p>Jangan mengirim data yang tidak diperlukan, termasuk nomor identitas, informasi medis, atau informasi finansial kandidat.</p></LegalSection>
    <LegalSection title="Tujuan pemrosesan"><p>Data digunakan untuk menyediakan akun dan lowongan, memproses pembayaran, melakukan moderasi dan pencegahan penipuan, meneruskan lamaran sesuai pilihan kandidat, mengirim pemberitahuan layanan, serta memenuhi kewajiban hukum yang berlaku.</p></LegalSection>
    <LegalSection title="Persetujuan kandidat"><p>Sebelum form internal dikirim, kandidat harus memberikan persetujuan eksplisit untuk membagikan data lamaran kepada perusahaan yang tercantum. Persetujuan dicatat bersama versi kebijakan, tujuan, dan waktu pemberian. Persetujuan pemasaran harus terpisah dan tidak boleh menjadi syarat melamar.</p></LegalSection>
    <LegalSection title="Penerima data"><p>Data dibagikan hanya kepada perusahaan tujuan lamaran dan penyedia layanan yang diperlukan untuk hosting, email, media, pembayaran, keamanan, atau distribusi sosial. Kami tidak menjual data pribadi kandidat.</p></LegalSection>
    <LegalSection title="Cookies dan sesi"><p>Cookies penting digunakan untuk login, keamanan sesi, pencegahan penyalahgunaan, dan preferensi dasar. Analytics non-esensial hanya boleh diaktifkan setelah mekanisme consent yang sesuai tersedia.</p></LegalSection>
    <LegalSection title="Penyimpanan dan penghapusan"><p>Data disimpan hanya selama diperlukan untuk tujuan layanan, keamanan, penyelesaian sengketa, dan kewajiban hukum. Jadwal operasional tersedia pada <Link className="font-bold underline" href="/hak-data">halaman hak data</Link>. Data yang tidak lagi diperlukan dihapus atau dianonimkan melalui job retensi yang diaudit.</p></LegalSection>
    <LegalSection title="Keamanan dan insiden"><p>Kami membatasi akses berdasarkan peran, mencatat tindakan penting, dan tidak memasukkan password, token, bukti pembayaran, atau data kandidat ke log aplikasi. Insiden yang berdampak pada pengguna akan ditangani melalui prosedur respons insiden.</p></LegalSection>
    <LegalSection title="Kontak"><p>Permintaan privasi, laporan scam, dan takedown dapat diajukan melalui kanal kontak resmi yang dipublikasikan LokerBali. Jangan mengirim password atau kode OTP.</p></LegalSection>
  </LegalPage>;
}
