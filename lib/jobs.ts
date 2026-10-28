export type Job = {
  slug: string;
  title: string;
  company: string;
  region: string;
  category: string;
  workType: "Full-time" | "Part-time" | "Contract" | "Internship";
  workplace: "On-site" | "Hybrid" | "Remote";
  salary: string;
  summary: string;
  publishedAt: string;
  expiresAt: string;
  featured?: boolean;
  urgent?: boolean;
};

export const jobs: Job[] = [
  {
    slug: "guest-relation-officer-seminyak",
    title: "Guest Relation Officer",
    company: "Sundara Hospitality",
    region: "Badung",
    category: "Hospitality",
    workType: "Full-time",
    workplace: "On-site",
    salary: "Rp4,2–5,5 juta",
    summary:
      "Menyambut tamu dan memastikan pengalaman menginap yang hangat di Seminyak.",
    publishedAt: "2026-08-29",
    expiresAt: "2026-09-29",
    featured: true,
  },
  {
    slug: "social-media-specialist-denpasar",
    title: "Social Media Specialist",
    company: "Karya Kreatif Bali",
    region: "Denpasar",
    category: "Marketing",
    workType: "Full-time",
    workplace: "Hybrid",
    salary: "Rp4–6 juta",
    summary:
      "Mengelola konten harian, kampanye, dan laporan performa kanal sosial.",
    publishedAt: "2026-08-28",
    expiresAt: "2026-09-28",
  },
  {
    slug: "barista-ubud",
    title: "Barista",
    company: "Titik Temu Ubud",
    region: "Gianyar",
    category: "Food & Beverage",
    workType: "Full-time",
    workplace: "On-site",
    salary: "Rp3,4–4,2 juta",
    summary:
      "Menyiapkan minuman, menjaga kualitas layanan, dan merawat area kerja.",
    publishedAt: "2026-08-27",
    expiresAt: "2026-09-27",
  },
  {
    slug: "frontend-engineer-bali",
    title: "Frontend Engineer",
    company: "Nusa Digital",
    region: "Denpasar",
    category: "Technology",
    workType: "Contract",
    workplace: "Remote",
    salary: "Rp9–14 juta",
    summary:
      "Membangun pengalaman web modern menggunakan React dan TypeScript.",
    publishedAt: "2026-08-26",
    expiresAt: "2026-09-26",
    featured: true,
  },
  {
    slug: "accounting-intern-sanur",
    title: "Accounting Intern",
    company: "Sanur Bay Group",
    region: "Denpasar",
    category: "Finance",
    workType: "Internship",
    workplace: "On-site",
    salary: "Rp2–2,5 juta",
    summary:
      "Mendukung pencatatan transaksi dan rekonsiliasi administrasi keuangan.",
    publishedAt: "2026-08-25",
    expiresAt: "2026-09-25",
  },
  {
    slug: "sales-property-canggu",
    title: "Property Sales Consultant",
    company: "Canggu Living",
    region: "Badung",
    category: "Sales",
    workType: "Full-time",
    workplace: "Hybrid",
    salary: "Gaji + komisi",
    summary: "Membantu calon pembeli menemukan properti yang sesuai di Bali.",
    publishedAt: "2026-08-24",
    expiresAt: "2026-09-24",
  },
];

export function findJobs(query = "", region = "", category = "") {
  const term = query.trim().toLocaleLowerCase("id");
  return jobs.filter(
    (job) =>
      (!term ||
        [job.title, job.company, job.summary].some((value) =>
          value.toLocaleLowerCase("id").includes(term),
        )) &&
      (!region || job.region === region) &&
      (!category || job.category === category),
  );
}
