import { db } from "@/lib/db";
import { confirmDataRights } from "@/lib/data-rights";
import { readLimitedBody, requestIdentity, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/security";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  try {
    await rateLimit(db, "data-export", requestIdentity(request), 5);
    const form = new URLSearchParams(await readLimitedBody(request, 2048));
    const data = await confirmDataRights(db, form.get("token") ?? "", "EXPORT");
    if (!data)
      return Response.json(
        { error: "Permintaan bukan ekspor." },
        { status: 400 },
      );
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="lokerbali-data.json"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json(
      { error: "Tautan tidak valid atau kedaluwarsa." },
      { status: 400 },
    );
  }
}
