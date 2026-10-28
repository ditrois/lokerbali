import { AccountShell } from "@/components/account-shell";
import { ActionForm } from "@/components/action-form";
import { tokenConsumeAction } from "@/app/actions";
export const metadata = {
  title: "Verifikasi email",
  robots: { index: false, follow: false },
};
export default async function VerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <AccountShell
      title="Verifikasi email Anda"
      description="Konfirmasikan bahwa alamat email ini milik Anda. Tautan hanya dapat digunakan satu kali."
    >
      <ActionForm
        action={tokenConsumeAction.bind(null, "VERIFY")}
        label="Verifikasi email"
      >
        <input type="hidden" name="token" value={token ?? ""} />
      </ActionForm>
    </AccountShell>
  );
}
