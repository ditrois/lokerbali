import { db } from "@/lib/db";
import { runMaintenance } from "@/lib/maintenance";
import { constantTimeMatch, logEvent, rateLimit } from "@/lib/security";
export async function POST(request: Request) {
  if ((process.env.CRON_SECRET?.length ?? 0) < 32)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !constantTimeMatch(
      request.headers.get("authorization"),
      process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : undefined,
    )
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await rateLimit(db, "cron", "maintenance", 6);
    return Response.json(await runMaintenance(db));
  } catch {
    logEvent("maintenance.failed");
    return Response.json(
      { error: "Maintenance incomplete; retry safely." },
      { status: 503 },
    );
  }
}
