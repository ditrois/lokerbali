import { z } from "zod";
import { emailSchema, optionalWebUrl, webUrl } from "./security";

const text = (minimum: number, maximum: number) =>
  z
    .string()
    .trim()
    .min(minimum)
    .max(maximum)
    .refine(
      (v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(v),
      "Teks mengandung karakter tidak valid.",
    );
export const companyInput = z.object({
  name: text(2, 120),
  legalName: text(0, 160),
  description: text(20, 3000),
  email: z.union([z.literal(""), emailSchema]),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,25}$/),
  website: optionalWebUrl,
  address: text(10, 500),
  logoAssetId: z.string().max(100).optional(),
});
export const applicationMethods = [
  "INTERNAL",
  "WHATSAPP",
  "EMAIL",
  "EXTERNAL",
] as const;
export const workTypes = [
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
] as const;
export const workplaces = ["On-site", "Hybrid", "Remote"] as const;
export const experiences = [
  "Semua tingkat",
  "Tanpa pengalaman",
  "1–2 tahun",
  "3–5 tahun",
  "5+ tahun",
] as const;

export const jobInput = z
  .object({
    title: text(5, 150),
    summary: text(20, 300),
    description: text(50, 12000),
    qualifications: text(20, 8000),
    region: text(1, 100),
    category: text(1, 100),
    workType: z.enum(workTypes),
    workplace: z.enum(workplaces),
    experience: z.enum(experiences),
    salaryMin: z.number().int().min(0).max(1_000_000_000).nullable(),
    salaryMax: z.number().int().min(0).max(1_000_000_000).nullable(),
    applicationMethod: z.enum(applicationMethods),
    applicationTarget: text(0, 2048),
    noCandidateFees: z.literal(true),
  })
  .superRefine((job, ctx) => {
    if (
      job.salaryMin !== null &&
      job.salaryMax !== null &&
      job.salaryMax < job.salaryMin
    )
      ctx.addIssue({
        code: "custom",
        path: ["salaryMax"],
        message: "Gaji maksimum harus lebih besar dari minimum.",
      });
    const valid =
      job.applicationMethod === "INTERNAL"
        ? !job.applicationTarget
        : job.applicationMethod === "EMAIL"
          ? emailSchema.safeParse(job.applicationTarget).success
          : job.applicationMethod === "WHATSAPP"
            ? /^62\d{8,13}$/.test(job.applicationTarget)
            : webUrl.safeParse(job.applicationTarget).success;
    if (!valid)
      ctx.addIssue({
        code: "custom",
        path: ["applicationTarget"],
        message: "Tujuan lamaran tidak sesuai metode yang dipilih.",
      });
    if (
      /biaya\s+(pendaftaran|lamaran|rekrutmen)|transfer\s+(uang|deposit)\s+(sebelum|untuk)\s+(melamar|interview)/i.test(
        `${job.description} ${job.qualifications}`,
      )
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Lowongan tidak boleh meminta biaya kepada kandidat.",
      });
    }
  });

export const candidateInput = z.object({
  name: text(2, 100),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,25}$/),
  coverLetter: text(20, 5000),
  consent: z.literal(true),
  website: z.literal("").default(""),
});
export const planInput = z.object({
  name: text(2, 100),
  price: z.number().int().min(1).max(2_147_483_647),
  durationDays: z.number().int().min(1).max(365),
  description: text(0, 500),
  benefits: z.array(text(1, 150)).max(20),
  active: z.boolean(),
  featured: z.boolean(),
  urgent: z.boolean(),
});
