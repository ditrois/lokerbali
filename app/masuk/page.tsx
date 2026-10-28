import { AccountShell } from "@/components/account-shell";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/fields";
import { loginAction } from "../actions";
export const metadata = { title: "Masuk", robots: { index: false } };
export default function LoginPage() {
  return (
    <AccountShell
      title="Masuk ke LokerBali"
      description="Kelola perusahaan, lowongan, pembayaran, dan kandidat Anda."
    >
      <ActionForm action={loginAction} label="Masuk">
        <Field
          label="Email"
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
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </ActionForm>
    </AccountShell>
  );
}
