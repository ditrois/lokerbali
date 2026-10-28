import { db } from "@/lib/db";
export async function Contact() {
  const settings = await db.siteSettings.findUnique({
    where: { id: "default" },
    select: { contactEmail: true },
  });
  return settings?.contactEmail ? (
    <p>
      Kontak privasi dan laporan scam:{" "}
      <a
        className="font-bold underline"
        href={`mailto:${settings.contactEmail}`}
      >
        {settings.contactEmail}
      </a>
      . Jangan mengirim kata sandi atau kode OTP.
    </p>
  ) : (
    <p>
      Gunakan formulir laporan pada halaman lowongan untuk scam/takedown, atau
      formulir hak data untuk ekspor dan penghapusan. Jangan mengirim kata sandi
      atau kode OTP.
    </p>
  );
}
