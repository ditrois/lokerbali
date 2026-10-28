import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import type { PrismaClient, StoredAsset } from "@prisma/client";
import sharp from "sharp";
import { appUrl, DomainError } from "./security";

export type AssetPurpose = "LOGO" | "PAYMENT" | "RESUME" | "SOCIAL";
export interface MediaStorage {
  upload(
    data: Buffer,
    input: { publicId: string; mimeType: string; public: boolean },
  ): Promise<{ publicId: string; url: string; resourceType: string }>;
  remove(
    asset: Pick<StoredAsset, "publicId" | "resourceType" | "purpose">,
  ): Promise<void>;
  download(asset: StoredAsset): Promise<Buffer>;
}

export function cloudinaryStorage(): MediaStorage {
  if (
    !process.env.CLOUDINARY_URL ||
    process.env.CLOUDINARY_URL.includes("key:secret")
  )
    throw new DomainError(
      "Penyimpanan media belum dikonfigurasi.",
      "CONFIGURATION",
    );
  // Read at call time, including workers that load .env after module imports.
  try {
    const config = new URL(process.env.CLOUDINARY_URL);
    if (
      config.protocol !== "cloudinary:" ||
      !config.username ||
      !config.password ||
      !/^[a-z0-9_-]+$/i.test(config.hostname)
    )
      throw new Error();
    cloudinary.config({
      cloud_name: config.hostname,
      api_key: decodeURIComponent(config.username),
      api_secret: decodeURIComponent(config.password),
      secure: true,
    });
  } catch {
    throw new DomainError(
      "Konfigurasi penyimpanan media tidak valid.",
      "CONFIGURATION",
    );
  }
  return {
    async upload(data, input) {
      const result = await new Promise<{
        public_id: string;
        secure_url: string;
        resource_type: string;
      }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: input.publicId,
            resource_type:
              input.mimeType === "application/pdf" ? "raw" : "image",
            type: input.public ? "upload" : "authenticated",
            overwrite: false,
            timeout: 20_000,
          },
          (error, result) =>
            error || !result
              ? reject(new DomainError("Unggahan media gagal."))
              : resolve(result),
        );
        stream.end(data);
      });
      return {
        publicId: result.public_id,
        url: result.secure_url,
        resourceType: result.resource_type,
      };
    },
    async remove(asset) {
      if (asset.publicId)
        await cloudinary.uploader.destroy(asset.publicId, {
          resource_type: asset.resourceType ?? "image",
          type: ["SOCIAL", "LOGO"].includes(asset.purpose)
            ? "upload"
            : "authenticated",
          invalidate: true,
        });
    },
    async download(asset) {
      if (!asset.publicId) throw new DomainError("Berkas tidak ditemukan.");
      const url = cloudinary.utils.private_download_url(
        asset.publicId,
        asset.resourceType === "raw"
          ? ""
          : asset.mimeType === "image/png"
            ? "png"
            : "jpg",
        {
          resource_type: asset.resourceType ?? "image",
          type: "authenticated",
          expires_at: Math.floor(Date.now() / 1000) + 60,
        },
      );
      const response = await fetch(url, {
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      });
      if (!response.ok)
        throw new DomainError("Berkas sementara tidak tersedia.");
      return Buffer.from(await response.arrayBuffer());
    },
  };
}

export async function validateFile(
  file: { data: Buffer; mimeType: string },
  purpose: AssetPurpose,
) {
  if (file.data.length === 0 || file.data.length > 5 * 1024 * 1024)
    throw new DomainError("Ukuran berkas harus antara 1 byte dan 5 MB.");
  const png = file.data
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg =
    file.data[0] === 255 && file.data[1] === 216 && file.data[2] === 255;
  const pdf = file.data.subarray(0, 5).toString() === "%PDF-";
  const mimeType = png
    ? "image/png"
    : jpeg
      ? "image/jpeg"
      : pdf
        ? "application/pdf"
        : "";
  if (
    !mimeType ||
    mimeType !== file.mimeType ||
    (pdf && ["LOGO", "SOCIAL"].includes(purpose))
  )
    throw new DomainError("Gunakan JPG, PNG, atau PDF yang valid.");
  if (pdf) {
    if (
      /\/JavaScript|\/JS\b|\/Launch|\/EmbeddedFile|\/OpenAction|\/AA\b/.test(
        file.data.toString("latin1"),
      )
    )
      throw new DomainError("PDF dengan konten aktif tidak didukung.");
    return { data: file.data, mimeType };
  }
  try {
    const image = sharp(file.data, { limitInputPixels: 20_000_000 }).rotate();
    const data = await (
      png ? image.png() : image.jpeg({ quality: 90 })
    ).toBuffer();
    if (data.length > 5 * 1024 * 1024) throw new Error("Too large");
    return { data, mimeType };
  } catch {
    throw new DomainError("Gambar rusak atau dimensinya terlalu besar.");
  }
}

export async function storeAsset(
  prisma: PrismaClient,
  input: {
    data: Buffer;
    mimeType: string;
    purpose: AssetPurpose;
    ownerId?: string;
    jobId?: string;
    temporary?: boolean;
  },
  storage?: MediaStorage,
) {
  const validated = await validateFile(input, input.purpose);
  const driver =
    process.env.STORAGE_DRIVER ??
    (process.env.NODE_ENV === "production" ? "cloudinary" : "database");
  if (!storage && driver !== "database" && driver !== "cloudinary")
    throw new DomainError("Konfigurasi penyimpanan tidak valid.");
  if (!storage && driver === "database" && process.env.RAILWAY_ENVIRONMENT_ID)
    throw new DomainError("Gunakan Cloudinary untuk penyimpanan produksi.");
  const external =
    storage ?? (driver === "cloudinary" ? cloudinaryStorage() : undefined);
  const id = randomUUID();
  const publicId = external
    ? `lokerbali/${input.purpose.toLowerCase()}/${id}`
    : undefined;
  // Register the provider ID before uploading. A lost upload response must not
  // strand a private CV/proof outside the retention/temporary-asset inventory.
  let asset = await prisma.storedAsset.create({
    data: {
      id,
      purpose: input.purpose,
      ownerId: input.ownerId,
      jobId: input.jobId,
      mimeType: validated.mimeType,
      size: validated.data.length,
      data: external ? undefined : new Uint8Array(validated.data),
      publicId,
      resourceType: external
        ? validated.mimeType === "application/pdf"
          ? "raw"
          : "image"
        : undefined,
      temporary: external ? true : (input.temporary ?? true),
    },
  });
  if (external) {
    const remote = await external.upload(validated.data, {
      publicId: publicId!,
      mimeType: validated.mimeType,
      public: ["LOGO", "SOCIAL"].includes(input.purpose),
    });
    asset = await prisma.storedAsset.update({
      where: { id },
      data: {
        publicId: remote.publicId,
        resourceType: remote.resourceType,
        url: remote.url,
        temporary: input.temporary ?? true,
      },
    });
  }
  return { ...asset, publicUrl: asset.url ?? appUrl(`/api/media/${asset.id}`) };
}

export async function deleteAsset(
  prisma: PrismaClient,
  asset: StoredAsset,
  storage?: MediaStorage,
) {
  if (asset.publicId) await (storage ?? cloudinaryStorage()).remove(asset);
  await prisma.storedAsset.deleteMany({ where: { id: asset.id } });
}
