"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="shell py-16">
      <h1 className="text-3xl font-black">Halaman sementara tidak tersedia</h1>
      <p className="my-5">
        Silakan coba lagi. Data yang telah tersimpan tetap aman.
      </p>
      <button
        className="pill bg-[var(--green)] px-6 py-3 font-bold text-white"
        onClick={reset}
      >
        Coba lagi
      </button>
    </main>
  );
}
