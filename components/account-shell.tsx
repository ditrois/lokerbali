import Link from "next/link";
export function AccountShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="shell py-14">
      <div className="mx-auto max-w-lg panel">
        <p className="font-bold text-[var(--green)]">Akun perusahaan</p>
        <h1 className="mt-2 text-3xl font-black">{title}</h1>
        <p className="my-6 text-[var(--muted)]">{description}</p>
        {children}
        <p className="mt-8 text-sm">
          <Link href="/masuk" className="font-bold underline">
            Masuk
          </Link>{" "}
          ·{" "}
          <Link href="/daftar" className="font-bold underline">
            Daftar perusahaan
          </Link>{" "}
          ·{" "}
          <Link href="/akun/lupa" className="underline">
            Lupa kata sandi
          </Link>
        </p>
      </div>
    </main>
  );
}
