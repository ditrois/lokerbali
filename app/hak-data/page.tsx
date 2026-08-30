import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { retentionRules } from "@/lib/retention";

export const metadata: Metadata = { title: "Hak dan Retensi Data", description: "Cara meminta akses, koreksi, ekspor, atau penghapusan data LokerBali." };

export default function DataRightsPage() {
  return <LegalPage eyebrow="Kendali atas data" title="Hak dan Retensi Data" updatedAt="30 Agustus 2026">
    <LegalSection title="Permintaan pengguna"><p>Pengguna dapat meminta akses, koreksi, ekspor, pembatasan, atau penghapusan data melalui kanal kontak resmi LokerBali. Tim akan memverifikasi identitas pemohon tanpa meminta password atau OTP dan mencatat penyelesaian permintaan.</p></LegalSection>
    <LegalSection title="Jadwal retensi default"><ul className="list-disc space-y-2 pl-6">{retentionRules.map((rule) => <li key={rule.entity}><strong className="text-[var(--ink)]">{rule.label}:</strong> {rule.description}</li>)}</ul></LegalSection>
    <LegalSection title="Pengecualian terbatas"><p>Penghapusan dapat ditunda bila data masih diperlukan untuk keamanan, sengketa aktif, pencegahan fraud, atau kewajiban hukum. Alasannya harus dicatat dan data dibatasi hanya untuk tujuan tersebut.</p></LegalSection>
    <LegalSection title="Prosedur operasional"><ol className="list-decimal space-y-2 pl-6"><li>Catat permintaan dan verifikasi identitas.</li><li>Temukan data pada akun, lamaran, pembayaran, dan log terkait.</li><li>Ekspor dalam format yang dapat dibaca bila diminta.</li><li>Hapus atau anonimkan data yang memenuhi syarat.</li><li>Catat audit event tanpa menyalin isi data pribadi.</li><li>Konfirmasi hasil kepada pemohon.</li></ol></LegalSection>
  </LegalPage>;
}
