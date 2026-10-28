import sharp from "sharp";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { storeAsset, type MediaStorage } from "../assets";

export const publicationSnapshot = z.object({
  title: z.string(),
  company: z.string(),
  summary: z.string(),
  region: z.string(),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  url: z.url(),
});
export type PublicationSnapshot = z.infer<typeof publicationSnapshot>;
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
function lines(value: string, width: number, maximum: number) {
  const words =
    value.match(new RegExp(`.{1,${width}}(?:\\s|$)|.{1,${width}}`, "g")) ?? [];
  return words
    .slice(0, maximum)
    .map((line, index) =>
      escape(
        line.trim() +
          (index === maximum - 1 && words.length > maximum ? "…" : ""),
      ),
    );
}
export async function renderSocialImage(
  snapshot: PublicationSnapshot,
  variant: "square" | "story",
) {
  const height = variant === "square" ? 1080 : 1920;
  const offset = variant === "story" ? 260 : 0;
  const text = (values: string[], y: number, size: number, color = "#17332b") =>
    `<text x="80" y="${y + offset}" fill="${color}" font-family="DejaVu Sans,Arial,sans-serif" font-size="${size}" font-weight="bold">${values.map((v, i) => `<tspan x="80" dy="${i ? size * 1.25 : 0}">${v}</tspan>`).join("")}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${height}"><rect width="1080" height="${height}" fill="#f7f3e8"/><rect width="1080" height="110" fill="#17332b"/><text x="80" y="74" fill="#c8ee73" font-family="DejaVu Sans,Arial,sans-serif" font-size="46" font-weight="bold">LOKERBALI</text>${text(lines(snapshot.title, 22, 3), 235, 72)}${text(lines(snapshot.company, 38, 2), 530, 38)}${text([escape(snapshot.region)], 650, 36)}${text(lines(snapshot.summary, 48, 3), 730, 30)}<rect x="60" y="${height - 190}" width="960" height="130" rx="30" fill="#187a5b"/><text x="100" y="${height - 130}" fill="white" font-family="DejaVu Sans,Arial,sans-serif" font-size="36" font-weight="bold">Lamar gratis · ${escape(new URL(snapshot.url).hostname)}</text><text x="100" y="${height - 85}" fill="white" font-family="DejaVu Sans,Arial,sans-serif" font-size="24">Informasi lengkap dan lamaran di website</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function ensureSocialAssets(
  prisma: PrismaClient,
  jobId: string,
  version: number,
  snapshot: PublicationSnapshot,
  storage?: MediaStorage,
) {
  const output: { variant: string; url: string; altText: string }[] = [];
  for (const variant of ["square", "story"] as const) {
    let row = await prisma.socialAsset.findUnique({
      where: {
        jobId_publicationVersion_variant: {
          jobId,
          publicationVersion: version,
          variant,
        },
      },
    });
    if (!row) {
      const asset = await storeAsset(
        prisma,
        {
          data: await renderSocialImage(snapshot, variant),
          mimeType: "image/png",
          purpose: "SOCIAL",
          jobId,
          temporary: true,
        },
        storage,
      );
      try {
        row = await prisma.$transaction(async (tx) => {
          const created = await tx.socialAsset.create({
            data: {
              jobId,
              publicationVersion: version,
              variant,
              assetId: asset.id,
              url: asset.publicUrl,
              altText: `Lowongan ${snapshot.title} di ${snapshot.company}, ${snapshot.region}. Lamaran gratis melalui LokerBali.`,
            },
          });
          await tx.storedAsset.update({
            where: { id: asset.id },
            data: { temporary: false },
          });
          return created;
        });
      } catch (error) {
        row = await prisma.socialAsset.findUnique({
          where: {
            jobId_publicationVersion_variant: {
              jobId,
              publicationVersion: version,
              variant,
            },
          },
        });
        if (!row) throw error; // A losing concurrent render remains temporary for cleanup.
      }
    }
    output.push({ variant, url: row.url, altText: row.altText });
  }
  return output;
}
