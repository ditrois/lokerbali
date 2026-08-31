import { notFound } from "next/navigation";
import { emailFixtures } from "@/lib/email/fixtures";
import { renderTransactionalEmail } from "@/lib/email/templates";

export default function EmailPreviewsPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <h1 className="text-3xl font-bold">Preview email transaksional</h1>
      {emailFixtures.map((fixture) => {
        const rendered = renderTransactionalEmail(fixture);
        return (
          <section className="rounded-xl border bg-white p-6" key={fixture.type}>
            <p className="text-sm font-semibold uppercase text-green-700">{fixture.type}</p>
            <h2 className="mt-2 text-xl font-bold">{rendered.subject}</h2>
            <iframe className="mt-4 h-80 w-full rounded border" srcDoc={rendered.html} title={fixture.type} />
          </section>
        );
      })}
    </main>
  );
}
