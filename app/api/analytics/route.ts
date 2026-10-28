import { z } from "zod";
import { db } from "@/lib/db";
import {
  optedIn,
  readLimitedBody,
  requestIdentity,
  sameOrigin,
} from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { rateLimit } from "@/lib/security";
export async function POST(request: Request) {
  if (!sameOrigin(request) || !optedIn(request))
    return new Response(null, { status: 204 });
  try {
    await rateLimit(db, "analytics", requestIdentity(request), 60);
    const input = z
      .object({
        event: z.enum(["search", "detail", "apply"]),
        source: z.string().max(100),
        medium: z.string().max(100),
        campaign: z.string().max(100),
      })
      .strict()
      .parse(JSON.parse(await readLimitedBody(request, 2048)));
    await recordMetric(db, input.event, input);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
