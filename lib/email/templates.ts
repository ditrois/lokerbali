import type { RenderedEmail, TransactionalEmail } from "./types";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

function layout(
  title: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): RenderedEmail {
  const safeTitle = escapeHtml(title);
  const safeParagraphs = paragraphs.map(escapeHtml);
  const actionHtml = action
    ? `<p><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#166534;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">${escapeHtml(action.label)}</a></p>`
    : "";

  return {
    subject: title,
    text: [
      ...paragraphs,
      action ? `${action.label}: ${action.url}` : "",
      "— Tim LokerBali",
    ]
      .filter(Boolean)
      .join("\n\n"),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033"><h1 style="font-size:24px">${safeTitle}</h1>${safeParagraphs.map((paragraph) => `<p>${paragraph}</p>`).join("")}${actionHtml}<p>— Tim LokerBali</p></div>`,
  };
}

export function renderTransactionalEmail(
  email: TransactionalEmail,
): RenderedEmail {
  switch (email.type) {
    case "data_rights":
      return layout(
        "Konfirmasi permintaan hak data",
        [
          `Halo ${email.name},`,
          "Gunakan tautan berikut untuk mengonfirmasi permintaan ekspor atau penghapusan data Anda. Abaikan jika Anda tidak membuat permintaan ini. Tautan berlaku selama 30 menit.",
        ],
        { label: "Tinjau permintaan", url: email.confirmationUrl },
      );
    case "email_verification":
      return layout(
        "Verifikasi email LokerBali",
        [
          `Halo ${email.name},`,
          "Verifikasi alamat email Anda untuk mengaktifkan akun LokerBali.",
        ],
        { label: "Verifikasi email", url: email.verificationUrl },
      );
    case "password_reset":
      return layout(
        "Atur ulang kata sandi LokerBali",
        [
          `Halo ${email.name},`,
          "Gunakan tautan berikut untuk membuat kata sandi baru. Abaikan email ini jika Anda tidak memintanya.",
        ],
        { label: "Atur ulang kata sandi", url: email.resetUrl },
      );
    case "payment_received":
      return layout("Pembayaran sedang diperiksa", [
        `Halo ${email.name},`,
        `Pembayaran untuk lowongan “${email.jobTitle}” sudah kami terima dan sedang diperiksa.`,
      ]);
    case "payment_approved":
      return layout("Pembayaran disetujui", [
        `Halo ${email.name},`,
        `Pembayaran untuk lowongan “${email.jobTitle}” telah disetujui. Lowongan akan masuk proses moderasi.`,
      ]);
    case "payment_rejected":
      return layout("Pembayaran perlu diperbaiki", [
        `Halo ${email.name},`,
        `Pembayaran untuk lowongan “${email.jobTitle}” belum dapat disetujui.`,
        `Alasan: ${email.reason}`,
      ]);
    case "moderation_approved":
      return layout("Lowongan lolos moderasi", [
        `Halo ${email.name},`,
        `Lowongan “${email.jobTitle}” telah disetujui dan siap dijadwalkan.`,
      ]);
    case "moderation_revision":
      return layout("Lowongan perlu direvisi", [
        `Halo ${email.name},`,
        `Lowongan “${email.jobTitle}” memerlukan perubahan.`,
        `Catatan: ${email.notes}`,
      ]);
    case "moderation_rejected":
      return layout("Lowongan ditolak", [
        `Halo ${email.name},`,
        `Lowongan “${email.jobTitle}” belum dapat kami tayangkan.`,
        `Alasan: ${email.reason}`,
      ]);
    case "job_published":
      return layout(
        "Lowongan sudah tayang",
        [
          `Halo ${email.name},`,
          `Lowongan “${email.jobTitle}” sudah dipublikasikan.`,
        ],
        { label: "Lihat lowongan", url: email.jobUrl },
      );
    case "job_expiring":
      return layout("Lowongan akan segera berakhir", [
        `Halo ${email.name},`,
        `Masa tayang lowongan “${email.jobTitle}” akan berakhir pada ${email.expiresAt}.`,
      ]);
    case "job_expired":
      return layout("Masa tayang lowongan berakhir", [
        `Halo ${email.name},`,
        `Masa tayang lowongan “${email.jobTitle}” telah berakhir.`,
      ]);
    case "application_received":
      return layout("Lamaran baru diterima", [
        `Halo ${email.name},`,
        `${email.applicantName} baru saja melamar lowongan “${email.jobTitle}”.`,
      ]);
    case "application_submitted":
      return layout("Lamaran berhasil dikirim", [
        `Halo ${email.name},`,
        `Lamaran Anda untuk “${email.jobTitle}” di ${email.companyName} telah dikirim.`,
      ]);
  }
}
