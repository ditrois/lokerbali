import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { cloudinaryStorage } from "@/lib/assets";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const asset = await db.storedAsset.findUnique({
    where: { id: (await params).id },
  });
  if (!asset) return new Response("Berkas tidak ditemukan.", { status: 404 });
  if (
    asset.purpose === "PAYMENT" &&
    !(await db.payment.findFirst({
      where: { evidenceAssetId: asset.id, evidencePurgedAt: null },
      select: { id: true },
    }))
  )
    return new Response("Berkas tidak ditemukan.", { status: 404 });
  if (
    asset.purpose === "RESUME" &&
    !(await db.jobApplication.findFirst({
      where: { resumeAssetId: asset.id, anonymizedAt: null },
      select: { id: true },
    }))
  )
    return new Response("Berkas tidak ditemukan.", { status: 404 });
  const publicAsset =
    !asset.temporary &&
    ((asset.purpose === "SOCIAL" &&
      !!(await db.socialAsset.findFirst({ where: { assetId: asset.id } }))) ||
      (asset.purpose === "LOGO" &&
        !!(await db.company.findFirst({
          where: {
            logoAssetId: asset.id,
            active: true,
            employer: { user: { suspendedAt: null, closedAt: null } },
          },
        }))));
  if (!publicAsset) {
    const user = await currentUser();
    if (!user) return new Response("Berkas tidak ditemukan.", { status: 404 });
    const candidateAsset =
      asset.purpose === "RESUME" &&
      !!(await db.jobApplication.findFirst({
        where: {
          resumeAssetId: asset.id,
          anonymizedAt: null,
          job: { employer: { userId: user.id } },
        },
      }));
    if (user.role !== "ADMIN" && asset.ownerId !== user.id && !candidateAsset)
      return new Response("Berkas tidak ditemukan.", { status: 404 });
  }
  if (publicAsset && asset.url) return Response.redirect(asset.url);
  try {
    const data = asset.data ?? (await cloudinaryStorage().download(asset));
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(data.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": publicAsset
          ? "public, max-age=300"
          : "private, no-store",
        ...(!publicAsset
          ? {
              "Content-Disposition": `attachment; filename="lokerbali-${asset.purpose.toLowerCase()}.${asset.mimeType === "application/pdf" ? "pdf" : asset.mimeType === "image/png" ? "png" : "jpg"}"`,
            }
          : {}),
      },
    });
  } catch {
    return Response.json(
      { error: "Berkas sementara tidak tersedia." },
      { status: 503 },
    );
  }
}
