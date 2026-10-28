import { AccountShell } from "@/components/account-shell";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/fields";
import { tokenRequestAction } from "@/app/actions";
export const metadata = { title: "Pulihkan akun", robots: { index: false } };
export default function RecoveryPage() {
  return (
    <AccountShell
      title="Pulihkan akun"
      description="Kami akan mengirim tautan pemulihan ke email akun Anda."
    >
      <ActionForm
        action={tokenRequestAction.bind(null, "RESET")}
        label="Kirim tautan pemulihan"
      >
        <Field
          label="Email akun"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </ActionForm>
      <h2 className="mt-9 mb-4 text-xl font-bold">
        Belum menerima verifikasi?
      </h2>
      <ActionForm
        action={tokenRequestAction.bind(null, "VERIFY")}
        label="Kirim ulang verifikasi"
      >
        <Field
          label="Email untuk verifikasi"
          name="email"
          type="email"
          required
        />
      </ActionForm>
    </AccountShell>
  );
}
