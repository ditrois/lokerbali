import { createHmac } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { readLimitedBody, requestIdentity } from "@/lib/http";
import { constantTimeMatch, rateLimit, transaction } from "@/lib/security";
export async function POST(request: Request) {
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;
  if (!secret || secret.length < 32)
    return Response.json(
      { error: "Layanan belum dikonfigurasi." },
      { status: 503 },
    );
  try {
    await rateLimit(db, "zernio-webhook", requestIdentity(request), 300);
    const body = await readLimitedBody(request);
    const expected = createHmac("sha256", secret).update(body).digest("hex");
    if (!constantTimeMatch(request.headers.get("x-zernio-signature"), expected))
      return Response.json(
        { error: "Signature tidak valid." },
        { status: 401 },
      );
    const value = z
      .object({
        id: z.string().max(200),
        event: z.string().max(100),
        post: z
          .object({ id: z.string().optional(), _id: z.string().optional() })
          .optional(),
        account: z
          .object({
            accountId: z.string().optional(),
            _id: z.string().optional(),
          })
          .optional(),
      })
      .parse(JSON.parse(body));
    await transaction(db, async (tx) => {
      const receipt = await tx.webhookReceipt.createMany({
        data: [{ key: `zernio:${value.id}`, provider: "ZERNIO" }],
        skipDuplicates: true,
      });
      if (!receipt.count) return;
      if (value.event === "account.disconnected") {
        const accountId = value.account?.accountId ?? value.account?._id;
        if (accountId)
          await tx.socialChannel.updateMany({
            where: { accountId },
            data: { active: false, verifiedAt: null },
          });
      }
      const postId = value.post?.id ?? value.post?._id;
      if (postId) {
        // A signed webhook wakes reconciliation; GET /posts remains authoritative.
        await tx.autopostJob.updateMany({
          where: {
            status: { not: "PROCESSING" },
            results: {
              some: { externalPostId: postId, status: { not: "SUCCEEDED" } },
            },
          },
          data: {
            availableAt: new Date(),
            finishedAt: null,
            status: "PENDING",
          },
        });
        await tx.autopostResult.updateMany({
          where: { externalPostId: postId, status: { not: "SUCCEEDED" } },
          data: { requiresReconciliation: false, nextAttemptAt: new Date() },
        });
      }
    });
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ error: "Webhook belum diproses." }, { status: 503 });
  }
}
