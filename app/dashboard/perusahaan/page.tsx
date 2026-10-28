import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field, Textarea } from "@/components/fields";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { companyAction } from "@/app/actions";
export default async function CompanyProfilePage() {
  const user = await requireUser("EMPLOYER");
  const company = await db.company.findFirst({
    where: { employer: { userId: user.id } },
  });
  return (
    <main className="shell max-w-3xl py-12">
      <h1 className="text-3xl font-black">Profil perusahaan</h1>
      <p className="my-5">
        Status: {company?.verifiedAt ? "Terverifikasi" : "Menunggu verifikasi"}.
        Perubahan profil akan diperiksa kembali.
      </p>
      {company && (
        <p className="mb-6">
          <Link
            href={`/perusahaan/${company.slug}`}
            className="font-bold underline"
          >
            Lihat profil publik
          </Link>
        </p>
      )}
      <ActionForm
        action={companyAction}
        className="panel"
        label="Simpan profil perusahaan"
      >
        <input
          type="hidden"
          name="logoAssetId"
          value={company?.logoAssetId ?? ""}
        />
        <Field
          label="Nama perusahaan"
          name="name"
          required
          minLength={2}
          maxLength={120}
          defaultValue={company?.name}
        />
        <Field
          label="Nama badan hukum"
          name="legalName"
          maxLength={160}
          defaultValue={company?.legalName ?? ""}
        />
        <Textarea
          label="Tentang perusahaan"
          name="description"
          required
          minLength={20}
          maxLength={3000}
          defaultValue={company?.description}
        />
        <Field
          label="Email publik perusahaan"
          name="email"
          type="email"
          defaultValue={company?.email ?? ""}
        />
        <Field
          label="Nomor telepon perusahaan"
          name="phone"
          type="tel"
          required
          defaultValue={company?.phone ?? ""}
        />
        <Field
          label="Website perusahaan"
          name="companyWebsite"
          type="url"
          placeholder="https://perusahaan.com"
          defaultValue={company?.website ?? ""}
        />
        <Textarea
          label="Alamat perusahaan"
          name="address"
          required
          minLength={10}
          maxLength={500}
          defaultValue={company?.address}
        />
        <Field
          label="Logo perusahaan"
          name="logo"
          type="file"
          accept="image/jpeg,image/png"
          hint="JPG atau PNG, maksimal 5 MB."
        />
      </ActionForm>
    </main>
  );
}
