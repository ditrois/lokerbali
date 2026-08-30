import type { ReactNode } from "react";

export function LegalPage({ eyebrow, title, updatedAt, children }: { eyebrow: string; title: string; updatedAt: string; children: ReactNode }) {
  return (
    <main className="shell py-14">
      <article className="mx-auto max-w-3xl">
        <p className="font-bold text-[var(--green)]">{eyebrow}</p>
        <h1 className="mt-2 text-4xl font-black md:text-5xl">{title}</h1>
        <p className="mt-4 text-sm text-[var(--muted)]">Terakhir diperbarui: {updatedAt}</p>
        <div className="mt-10 space-y-9 leading-7 text-[var(--muted)]">{children}</div>
      </article>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="text-2xl font-black text-[var(--ink)]">{title}</h2><div className="mt-3 space-y-3">{children}</div></section>;
}
