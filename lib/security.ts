import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";

export class DomainError extends Error {
  constructor(
    message: string,
    public code = "INVALID",
  ) {
    super(message);
  }
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const passwordSchema = z
  .string()
  .min(12, "Gunakan minimal 12 karakter.")
  .max(128);
export const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");
export const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "loker";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32 || value.startsWith("replace-"))
    throw new DomainError("Layanan akun belum dikonfigurasi.", "CONFIGURATION");
  return createHash("sha256").update(value).digest();
}

export function pseudonym(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}
export function encrypt(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), body]
    .map((part) => part.toString("base64url"))
    .join(".");
}
export function decrypt<T>(value: string): T {
  const [iv, tag, body] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64url"));
  const cipher = createDecipheriv("aes-256-gcm", secret(), iv);
  cipher.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8"),
  );
}

const scryptAsync = promisify(scrypt);
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptAsync(
    passwordSchema.parse(password),
    salt,
    64,
  )) as Buffer;
  return `scrypt$${salt}$${hash.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string | null) {
  const [algorithm, salt, value] = (stored ?? "").split("$");
  if (
    password.length > 128 ||
    algorithm !== "scrypt" ||
    !/^[a-f0-9]{32}$/.test(salt ?? "") ||
    !/^[a-f0-9]{128}$/.test(value ?? "")
  )
    return false;
  const hash = (await scryptAsync(password, salt, 64)) as Buffer;
  return timingSafeEqual(hash, Buffer.from(value, "hex"));
}

export const webUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        /^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
        !/(^|\.)(localhost|local|internal|test|invalid)$/i.test(url.hostname)
      );
    } catch {
      return false;
    }
  }, "Gunakan URL HTTPS publik yang valid.");
export const optionalWebUrl = z
  .union([z.literal(""), webUrl])
  .transform((value) => value || null);

export function appUrl(path = "/") {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (!configured && process.env.NODE_ENV === "production")
    throw new DomainError("Alamat situs belum dikonfigurasi.", "CONFIGURATION");
  const origin = configured ?? "http://localhost:3000";
  const parsed = new URL(origin);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    (process.env.NODE_ENV === "production" &&
      parsed.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(parsed.hostname))
  ) {
    throw new DomainError(
      "Konfigurasi alamat situs tidak valid.",
      "CONFIGURATION",
    );
  }
  return new URL(path, parsed.origin).toString();
}

export async function transaction<T>(
  prisma: PrismaClient,
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: "Serializable",
        timeout: 15_000,
      });
    } catch (cause) {
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2034" &&
        attempt < 3
      )
        continue;
      throw cause;
    }
  }
  throw new DomainError("Silakan coba kembali.");
}

export async function requireActor(
  tx: Prisma.TransactionClient,
  userId: string,
  role?: "ADMIN" | "EMPLOYER",
) {
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (
    !user ||
    !user.emailVerifiedAt ||
    user.suspendedAt ||
    user.closedAt ||
    (role && user.role !== role)
  ) {
    throw new DomainError(
      "Anda tidak memiliki akses untuk tindakan ini.",
      "FORBIDDEN",
    );
  }
  return user;
}

/** Fixed-window limits are atomic across application replicas; no raw identifier is stored. */
export async function rateLimit(
  prisma: PrismaClient,
  scope: string,
  identity: string,
  limit: number,
  windowMs = 60_000,
  now = new Date(),
) {
  const bucket = Math.floor(now.getTime() / windowMs);
  const key = pseudonym(`${scope}:${identity}:${bucket}`);
  const result = await prisma.rateLimit.upsert({
    where: { key },
    create: { key, count: 1, resetAt: new Date((bucket + 1) * windowMs) },
    update: { count: { increment: 1 } },
  });
  if (result.count > limit)
    throw new DomainError(
      "Terlalu banyak permintaan. Coba lagi nanti.",
      "RATE_LIMITED",
    );
}

export function constantTimeMatch(
  value: string | null,
  expected: string | undefined,
) {
  if (!value || !expected || expected.length < 32) return false;
  return timingSafeEqual(
    createHash("sha256").update(value).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

/** Log only allowlisted operational identifiers/counters, never Error objects or payloads. */
export function logEvent(
  event: string,
  fields: Record<string, string | number | boolean> = {},
) {
  console.info(
    JSON.stringify({ event, ...fields, at: new Date().toISOString() }),
  );
}
