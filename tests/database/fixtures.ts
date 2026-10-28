import type { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../../prisma/seed-store";
import { saveCompany, saveJob, verifyCompany } from "../../lib/marketplace";
import { hashPassword, tokenHash } from "../../lib/security";

export const testPassword = "A-private-test-password-123!";
export const testRefundPolicy =
  "TEST ONLY: synthetic refund-policy text for automated checks, not approved commercial terms.";
export const testRefundPolicyHash = tokenHash(testRefundPolicy);
export const jobValues = {
  title: "Barista Berpengalaman",
  summary: "Bergabung dengan tim kopi yang ramah di Bali.",
  description:
    "Menyiapkan kopi berkualitas dan memberikan pelayanan hangat bagi tamu. Bekerja bersama tim operasional setiap hari.",
  qualifications:
    "Komunikatif, bertanggung jawab, dan memiliki pengalaman membuat kopi.",
  region: "Badung",
  category: "Hospitality",
  workType: "Full-time",
  workplace: "On-site",
  experience: "1–2 tahun",
  salaryMin: 4000000,
  salaryMax: 6000000,
  applicationMethod: "INTERNAL",
  applicationTarget: "",
  noCandidateFees: true,
};
export const candidateValues = {
  name: "Ayu Kandidat",
  email: "candidate@example.test",
  phone: "628123456789",
  coverLetter:
    "Saya tertarik dengan posisi ini dan memiliki pengalaman yang relevan.",
  consent: true,
  website: "",
};
let passwordHash: string | undefined;
export async function actors(prisma: PrismaClient) {
  await seedDatabase(prisma, {
    plans: [
      { name: "Test plan", price: 100000, durationDays: 30, active: true },
    ],
  });
  passwordHash ??= await hashPassword(testPassword);
  const [admin, employer, other] = await Promise.all([
    prisma.user.create({
      data: {
        email: "admin@example.test",
        name: "Admin",
        role: "ADMIN",
        emailVerifiedAt: new Date(),
        passwordHash,
      },
    }),
    prisma.user.create({
      data: {
        email: "employer@example.test",
        name: "Employer",
        emailVerifiedAt: new Date(),
        passwordHash,
      },
    }),
    prisma.user.create({
      data: {
        email: "other@example.test",
        name: "Other",
        emailVerifiedAt: new Date(),
        passwordHash,
      },
    }),
  ]);
  const company = await saveCompany(prisma, employer.id, {
    name: "Kopi Bali",
    legalName: "PT Kopi Bali",
    description:
      "Perusahaan kopi lokal yang menyambut talenta dari seluruh Bali.",
    email: "office@example.com",
    phone: "628123456789",
    website: "https://example.com",
    address: "Jalan Raya Bali 123, Badung",
  });
  await verifyCompany(prisma, admin.id, company.id, true, true);
  await prisma.siteSettings.create({
    data: {
      id: "default",
      checkoutEnabled: true,
      refundPolicy: testRefundPolicy,
      manualPaymentInstructions: "Transfer ke rekening TEST ONLY",
      contactEmail: "support@example.com",
    },
  });
  const plan = await prisma.postingPlan.findFirstOrThrow();
  const job = await saveJob(prisma, employer.id, jobValues);
  return { admin, employer, other, company, plan, job };
}
