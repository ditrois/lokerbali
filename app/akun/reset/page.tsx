import { AccountShell } from "@/components/account-shell";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/fields";
import { tokenConsumeAction } from "@/app/actions";
export const metadata = {
  title: "Atur ulang kata sandi",
  robots: { index: false, follow: false },
};
export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <AccountShell
      title="Buat kata sandi baru"
      description="Sesi lama akan berakhir setelah kata sandi diperbarui."
    >
      <ActionForm
        action={tokenConsumeAction.bind(null, "RESET")}
        label="Simpan kata sandi"
      >
        <input type="hidden" name="token" value={token ?? ""} />
        <Field
          label="Kata sandi baru"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
      </ActionForm>
    </AccountShell>
  );
}
