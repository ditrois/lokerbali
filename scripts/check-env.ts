import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const invalid: string[] = [];
for (const name of [
  "DATABASE_URL",
  "AUTH_SECRET",
  "CRON_SECRET",
  "NEXT_PUBLIC_APP_URL",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "CLOUDINARY_URL",
  "ZERNIO_API_KEY",
  "ZERNIO_WEBHOOK_SECRET",
]) {
  const value = process.env[name];
  if (!value || value.startsWith("replace-") || value.includes("key:secret")) {
    invalid.push(name);
    continue;
  }
  if (
    ["AUTH_SECRET", "CRON_SECRET", "ZERNIO_WEBHOOK_SECRET"].includes(name) &&
    value.length < 32
  )
    invalid.push(name);
  if (name === "NEXT_PUBLIC_APP_URL") {
    try {
      const url = new URL(value);
      if (
        url.protocol !== "https:" ||
        /localhost|127\.0\.0\.1|\.test$/.test(url.hostname) ||
        url.username ||
        url.password
      )
        invalid.push(name);
    } catch {
      invalid.push(name);
    }
  }
  if (name === "DATABASE_URL" && !/^postgres(ql)?:\/\//.test(value))
    invalid.push(name);
}
if (
  process.env.MIDTRANS_PRODUCTION === "true" &&
  !process.env.MIDTRANS_SERVER_KEY
)
  invalid.push("MIDTRANS_SERVER_KEY");
if (invalid.length) {
  console.error(
    `Missing or invalid production settings: ${[...new Set(invalid)].join(", ")}`,
  );
  process.exitCode = 1;
} else
  console.info(
    "Required production settings are present. Live authorization, domain verification, connected channels, and payment smoke tests must still be verified.",
  );
