"use client";
import { useEffect, useSyncExternalStore } from "react";
import { attribution, attributionFromCookie } from "@/lib/attribution";
function consent() {
  return (
    document.cookie
      .split(";")
      .map((v) => v.trim())
      .find((v) => /^lb_analytics=(yes|no)$/.test(v))
      ?.split("=")[1] ?? ""
  );
}
function subscribe(callback: () => void) {
  window.addEventListener("lokerbali-consent", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("lokerbali-consent", callback);
    window.removeEventListener("focus", callback);
  };
}
export function AnalyticsConsent() {
  const choice = useSyncExternalStore(subscribe, consent, () => "loading");
  function choose(value: string) {
    document.cookie = `lb_analytics=${value}; Path=/; Max-Age=15552000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    if (value === "no")
      document.cookie = "lb_attribution=; Path=/; Max-Age=0; SameSite=Lax";
    window.dispatchEvent(new Event("lokerbali-consent"));
  }
  if (choice === "loading") return null;
  return !choice ? (
    <section
      aria-label="Pilihan analitik"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl panel shadow-xl"
    >
      <p className="text-sm">
        Bantu kami mengukur pencarian dan lamaran dengan analitik opsional tanpa
        nama, email, atau isi pencarian.
      </p>
      <div className="mt-4 flex gap-4">
        <button
          onClick={() => choose("no")}
          className="rounded-full border border-[var(--line)] px-4 py-2 font-bold"
        >
          Tolak analitik
        </button>
        <button
          onClick={() => choose("yes")}
          className="rounded-full bg-[var(--green)] px-4 py-2 font-bold text-white"
        >
          Izinkan analitik
        </button>
      </div>
    </section>
  ) : (
    <button
      onClick={() => choose(choice === "yes" ? "no" : "yes")}
      className="mt-4 text-sm underline"
    >
      Analitik opsional:{" "}
      {choice === "yes" ? "aktif (nonaktifkan)" : "nonaktif (aktifkan)"}
    </button>
  );
}
export function PageMetric({ event }: { event: "search" | "detail" }) {
  useEffect(() => {
    let sent = false;
    function send() {
      if (sent || consent() !== "yes") return;
      sent = true;
      const params = new URLSearchParams(location.search);
      const tags = params.has("utm_source")
        ? attribution({
            source: params.get("utm_source") ?? "",
            medium: params.get("utm_medium") ?? "",
            campaign: params.get("utm_campaign") ?? "",
          })
        : attributionFromCookie(document.cookie);
      if (tags.source)
        document.cookie = `lb_attribution=${encodeURIComponent(JSON.stringify(tags))}; Path=/; Max-Age=3600; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event, ...tags }),
        keepalive: true,
      });
    }
    send();
    window.addEventListener("lokerbali-consent", send);
    return () => window.removeEventListener("lokerbali-consent", send);
  }, [event]);
  return null;
}
