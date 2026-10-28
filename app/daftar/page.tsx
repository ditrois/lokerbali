import Link from "next/link";
import { AccountShell } from "@/components/account-shell";
import { ActionForm } from "@/components/action-form";
import { Check, Field } from "@/components/fields";
import { registerAction } from "../actions";
export const metadata = { title: "Daftar perusahaan" };
export default function RegistrationPage() {
  return (
    <AccountShell
      title="Mulai merekrut di Bali"
      description="Daftar sebagai pemberi kerja. Kandidat dapat mencari dan melamar tanpa akun."
    >
      <ActionForm action={registerAction} label="Daftar perusahaan">
        <Field
          label="Nama penanggung jawab"
          name="name"
          autoComplete="name"
          required
          minLength={2}
          maxLength={100}
        />
        <Field
          label="Email kerja"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
        <Field
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
          hint="Minimal 12 karakter. Gunakan kata sandi yang unik."
        />
        <Check
          name="consent"
          required
          label="Saya menyetujui Ketentuan dan Kebijakan Privasi LokerBali."
        />
        <p className="text-sm">
          <Link href="/ketentuan" className="underline">
            Baca ketentuan
          </Link>{" "}
          dan{" "}
          <Link href="/privasi" className="underline">
            kebijakan privasi
          </Link>
          .
        </p>
      </ActionForm>
    </AccountShell>
  );
}
