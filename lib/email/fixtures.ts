import type { TransactionalEmail } from "./types";

export const emailFixtures: TransactionalEmail[] = [
  {
    type: "data_rights",
    name: "Ayu",
    confirmationUrl: "https://lokerbali.test/hak-data/konfirmasi?token=example",
  },
  {
    type: "email_verification",
    name: "Ayu",
    verificationUrl: "https://lokerbali.test/verifikasi/token",
  },
  {
    type: "password_reset",
    name: "Ayu",
    resetUrl: "https://lokerbali.test/reset/token",
  },
  { type: "payment_received", name: "Made", jobTitle: "Barista" },
  { type: "payment_approved", name: "Made", jobTitle: "Barista" },
  {
    type: "payment_rejected",
    name: "Made",
    jobTitle: "Barista",
    reason: "Bukti pembayaran tidak terbaca",
  },
  { type: "moderation_approved", name: "Made", jobTitle: "Barista" },
  {
    type: "moderation_revision",
    name: "Made",
    jobTitle: "Barista",
    notes: "Tambahkan rentang gaji",
  },
  {
    type: "moderation_rejected",
    name: "Made",
    jobTitle: "Barista",
    reason: "Tidak sesuai ketentuan",
  },
  {
    type: "job_published",
    name: "Made",
    jobTitle: "Barista",
    jobUrl: "https://lokerbali.test/lowongan/barista",
  },
  {
    type: "job_expiring",
    name: "Made",
    jobTitle: "Barista",
    expiresAt: "31 Agustus 2026",
  },
  { type: "job_expired", name: "Made", jobTitle: "Barista" },
  {
    type: "application_received",
    name: "Made",
    jobTitle: "Barista",
    applicantName: "Ayu",
  },
  {
    type: "application_submitted",
    name: "Ayu",
    jobTitle: "Barista",
    companyName: "Kopi Bali",
  },
];
