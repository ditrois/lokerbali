import { db } from "@/lib/db";
import { publicJobWhere } from "@/lib/marketplace";
import { appUrl, rateLimit, webUrl } from "@/lib/security";
import { optedIn, requestIdentity } from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { attributionFromCookie } from "@/lib/attribution";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    await rateLimit(db, "apply-click", requestIdentity(request), 60);
    const job = await db.job.findFirst({
      where: { slug: (await params).slug, ...publicJobWhere() },
    });
    if (!job)
      return Response.json(
        { error: "Lowongan sudah tidak menerima lamaran." },
        { status: 410 },
      );
    if (optedIn(request)) {
      const query = new URL(request.url).searchParams;
      await recordMetric(
        db,
        "apply",
        query.has("utm_source")
          ? {
              source: query.get("utm_source") ?? "",
              medium: query.get("utm_medium") ?? "",
              campaign: query.get("utm_campaign") ?? "",
            }
          : attributionFromCookie(request.headers.get("cookie") ?? ""),
      );
    }
    let target: string;
    switch (job.applicationMethod) {
      case "INTERNAL":
        target = appUrl(`/lowongan/${job.slug}#lamar`);
        break;
      case "WHATSAPP":
        if (!/^62\d{8,13}$/.test(job.applicationTarget)) throw new Error();
        target = `https://wa.me/${job.applicationTarget}?text=${encodeURIComponent(`Halo, saya ingin melamar posisi ${job.title} melalui LokerBali.`)}`;
        break;
      case "EMAIL":
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(job.applicationTarget))
          throw new Error();
        target = `mailto:${encodeURIComponent(job.applicationTarget)}?subject=${encodeURIComponent(`Lamaran ${job.title} — LokerBali`)}`;
        break;
      case "EXTERNAL":
        target = webUrl.parse(job.applicationTarget);
        break;
      default:
        throw new Error();
    }
    // NextResponse.redirect restricts non-HTTP schemes; a normal 303 also supports mailto.
    return new Response(null, {
      status: 303,
      headers: { Location: target, "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Lamaran sementara tidak tersedia." },
      { status: 400 },
    );
  }
}
