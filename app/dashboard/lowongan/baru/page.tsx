import { db } from "@/lib/db";
import { JobForm } from "@/components/job-form";
import { siteSettings } from "@/lib/marketplace";
export default async function NewJobPage() {
  const [regions, categories, settings] = await Promise.all([
    db.baliRegion.findMany({ orderBy: { name: "asc" } }),
    db.jobCategory.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
    }),
    siteSettings(db),
  ]);
  return (
    <main className="shell max-w-4xl py-12">
      <h1 className="mb-8 text-3xl font-black">Buat lowongan baru</h1>
      <JobForm
        regions={regions}
        categories={categories}
        defaultMethod={settings.defaultApplicationMethod}
        requireSalary={settings.requireSalary}
      />
    </main>
  );
}
