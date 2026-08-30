const status = [
  { label: "Draft", count: 2 }, { label: "Menunggu pembayaran", count: 1 }, { label: "Dalam review", count: 3 }, { label: "Tayang", count: 8 }
];
export default function DashboardPage() {
  return <main className="shell py-14"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="font-bold text-[var(--green)]">Dashboard perusahaan</p><h1 className="mt-2 text-4xl font-black">Kelola lowongan</h1></div><button className="pill bg-[var(--green)] px-6 py-4 font-bold text-white">+ Buat lowongan</button></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{status.map((item) => <div key={item.label} className="rounded-3xl border border-[var(--line)] bg-white p-6"><p className="text-sm text-[var(--muted)]">{item.label}</p><p className="mt-2 text-4xl font-black">{item.count}</p></div>)}</div><div className="mt-10 overflow-hidden rounded-3xl border border-[var(--line)] bg-white"><div className="border-b border-[var(--line)] p-6"><h2 className="text-xl font-black">Lowongan terbaru</h2></div><div className="p-6 text-[var(--muted)]">Hubungkan database untuk mengelola lowongan perusahaan secara langsung.</div></div></main>;
}
