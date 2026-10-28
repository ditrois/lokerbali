import type { Job } from "@prisma/client";
import { jobAction } from "@/app/actions";
import {
  applicationMethods,
  experiences,
  workplaces,
  workTypes,
} from "@/lib/validation";
import { ActionForm } from "./action-form";
import { Check, Field, Select, Textarea } from "./fields";

export function JobForm({
  job,
  regions,
  categories,
  defaultMethod = "INTERNAL",
  requireSalary = false,
}: {
  job?: Job;
  regions: { name: string }[];
  categories: { name: string }[];
  defaultMethod?: string;
  requireSalary?: boolean;
}) {
  return (
    <ActionForm
      action={jobAction.bind(null, job?.id ?? null)}
      className="panel"
      label={job ? "Simpan perubahan" : "Simpan draft"}
    >
      <input type="hidden" name="revision" value={job?.revision ?? 0} />
      <Field
        label="Judul posisi"
        name="title"
        required
        minLength={5}
        maxLength={150}
        defaultValue={job?.title}
      />
      <Textarea
        label="Ringkasan lowongan"
        name="summary"
        required
        minLength={20}
        maxLength={300}
        defaultValue={job?.summary}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Wilayah"
          name="region"
          defaultValue={job?.region}
          required
        >
          {regions.map((r) => (
            <option key={r.name}>{r.name}</option>
          ))}
        </Select>
        <Select
          label="Kategori"
          name="category"
          defaultValue={job?.category}
          required
        >
          {categories.map((r) => (
            <option key={r.name}>{r.name}</option>
          ))}
        </Select>
        <Select label="Tipe kerja" name="workType" defaultValue={job?.workType}>
          {workTypes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select
          label="Tempat kerja"
          name="workplace"
          defaultValue={job?.workplace}
        >
          {workplaces.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
        <Select
          label="Pengalaman"
          name="experience"
          defaultValue={job?.experience}
        >
          {experiences.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Select>
      </div>
      <Textarea
        label="Deskripsi pekerjaan"
        name="description"
        required
        minLength={50}
        maxLength={12000}
        defaultValue={job?.description}
      />
      <Textarea
        label="Kualifikasi"
        name="qualifications"
        required
        minLength={20}
        maxLength={8000}
        defaultValue={job?.qualifications}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Gaji minimum per bulan (IDR)"
          name="salaryMin"
          type="number"
          min={0}
          max={1000000000}
          required={requireSalary}
          defaultValue={job?.salaryMin ?? ""}
        />
        <Field
          label="Gaji maksimum per bulan (IDR)"
          name="salaryMax"
          type="number"
          min={0}
          max={1000000000}
          required={requireSalary}
          defaultValue={job?.salaryMax ?? ""}
        />
      </div>
      <Select
        label="Metode lamaran"
        name="applicationMethod"
        defaultValue={job?.applicationMethod ?? defaultMethod}
      >
        {applicationMethods.map((v) => (
          <option key={v} value={v}>
            {
              {
                INTERNAL: "Formulir LokerBali",
                WHATSAPP: "WhatsApp",
                EMAIL: "Email",
                EXTERNAL: "Website eksternal",
              }[v]
            }
          </option>
        ))}
      </Select>
      <Field
        label="Tujuan lamaran"
        name="applicationTarget"
        defaultValue={job?.applicationTarget}
        maxLength={2048}
        hint="Kosongkan untuk formulir LokerBali. WhatsApp: 628xxxxxxxx. Email: alamat email. Eksternal: URL HTTPS."
      />
      <Check
        name="noCandidateFees"
        required
        defaultChecked={!!job}
        label="Saya memastikan proses rekrutmen ini tidak memungut biaya dari kandidat dan seluruh informasi benar."
      />
      <p className="text-sm text-[var(--muted)]">
        Perubahan lowongan setelah review atau publikasi akan memerlukan review
        kembali.
      </p>
    </ActionForm>
  );
}
