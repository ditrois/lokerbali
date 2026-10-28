import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { decrypt } from "../lib/security";
import { testPassword, testRefundPolicy } from "./fixtures";
import type { TransactionalEmail } from "../lib/email/types";
const db = new PrismaClient();
test.afterAll(async () => {
  await db.$disconnect();
});

async function noAnalytics(context: BrowserContext) {
  await context.addCookies([
    {
      name: "lb_analytics",
      value: "no",
      url: "http://localhost:3000",
      sameSite: "Lax",
    },
  ]);
}
async function login(page: Page, email: string) {
  await page.goto("/masuk");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(testPassword);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/(dashboard|admin)$/);
}
async function verificationLink(email: string) {
  const message = await db.emailDelivery.findFirstOrThrow({
    where: { recipient: email, event: "email_verification" },
    orderBy: { createdAt: "desc" },
  });
  const payload = decrypt<TransactionalEmail>(message.payloadEncrypted!);
  if (payload.type !== "email_verification")
    throw new Error("Missing verification template");
  return payload.verificationUrl;
}
async function imageFile() {
  return {
    name: "proof.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 160, height: 120, channels: 3, background: "#187a5b" },
    })
      .png()
      .toBuffer(),
  };
}
test("registration, verified company, draft, payment review, publication, application, report and suspension", async ({
  browser,
  page,
  context,
}) => {
  await noAnalytics(context);
  const email = "journey@example.test";
  await page.goto("/daftar");
  await page.getByLabel("Nama penanggung jawab").fill("Made Journey");
  await page.getByLabel("Email kerja").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(testPassword);
  await page.getByLabel("Saya menyetujui Ketentuan").check();
  await page
    .getByRole("button", { name: "Daftar perusahaan", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("email verifikasi");
  await page.goto(await verificationLink(email));
  await page
    .getByRole("button", { name: "Verifikasi email", exact: true })
    .click();
  await expect(page).toHaveURL(/\/masuk/);
  await login(page, email);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/dashboard/perusahaan");
  await page
    .getByLabel("Nama perusahaan", { exact: true })
    .fill("Journey Kopi Bali");
  await page.getByLabel("Nama badan hukum").fill("PT Journey Kopi Bali");
  await page
    .getByLabel("Tentang perusahaan")
    .fill(
      "Perusahaan kopi Bali yang mencari talenta ramah dan bertanggung jawab.",
    );
  await page.getByLabel("Email publik perusahaan").fill("office@example.com");
  await page.getByLabel("Nomor telepon perusahaan").fill("628123456789");
  await page.getByLabel("Website perusahaan").fill("https://example.com");
  await page
    .getByLabel("Alamat perusahaan")
    .fill("Jalan Raya Seminyak 123, Badung, Bali");
  await page.getByRole("button", { name: "Simpan profil perusahaan" }).click();
  await expect(page.getByRole("status")).toContainText("Profil disimpan");

  const adminContext = await browser.newContext();
  await noAnalytics(adminContext);
  const admin = await adminContext.newPage();
  await login(admin, "admin@example.test");
  await admin.goto("/admin/perusahaan");
  const companyForm = admin.locator("form").filter({
    has: admin.getByRole("heading", {
      name: "Journey Kopi Bali",
      exact: true,
    }),
  });
  await companyForm.getByLabel("Perusahaan terverifikasi").check();
  await companyForm
    .getByRole("button", { name: "Simpan verifikasi perusahaan" })
    .click();
  await expect(companyForm.getByRole("status")).toContainText("berhasil");

  await page.goto("/dashboard/lowongan/baru");
  await page.getByLabel("Judul posisi").fill("Barista Journey Bali");
  await page
    .getByLabel("Ringkasan lowongan")
    .fill("Bergabung dengan tim kopi lokal kami yang ramah di Bali.");
  await page
    .getByLabel("Wilayah", { exact: true })
    .selectOption({ label: "Badung" });
  await page
    .getByLabel("Kategori", { exact: true })
    .selectOption({ label: "Hospitality" });
  await page
    .getByLabel("Deskripsi pekerjaan")
    .fill(
      "Menyajikan kopi berkualitas untuk tamu dan merawat peralatan bersama tim operasional setiap hari.",
    );
  await page
    .getByLabel("Kualifikasi", { exact: true })
    .fill(
      "Memiliki pengalaman sebagai barista, komunikatif, serta bertanggung jawab.",
    );
  await page.getByLabel("Gaji minimum").fill("4000000");
  await page.getByLabel("Gaji maksimum").fill("6000000");
  await page.getByLabel("Saya memastikan").check();
  await page.getByRole("button", { name: "Simpan draft", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/lowongan\/(?!baru$)[^/]+$/);
  const job = await db.job.findFirstOrThrow({
    where: { title: "Barista Journey Bali" },
  });
  expect(job.status).toBe("DRAFT");
  expect((await page.request.get(`/lowongan/${job.slug}`)).status()).toBe(404);
  await page.getByRole("link", { name: "Pratinjau lowongan" }).click();
  await expect(page.getByText("Pratinjau privat")).toBeVisible();
  await page.goto(`/dashboard/lowongan/${job.id}`);
  await expect(page.getByText(testRefundPolicy, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Lanjut ke pembayaran" }).click();
  await expect(page).toHaveURL(/\/dashboard\/order\//);
  await expect(page.getByText(testRefundPolicy, { exact: true })).toBeVisible();
  expect(
    (await db.order.findUniqueOrThrow({ where: { jobId: job.id } }))
      .refundPolicySnapshot,
  ).toBe(testRefundPolicy);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await page
    .getByLabel("Bukti pembayaran", { exact: true })
    .setInputFiles(await imageFile());
  await page.getByRole("button", { name: "Kirim bukti pembayaran" }).click();
  await expect(page.getByRole("status")).toContainText("menunggu pemeriksaan");
  const payment = await db.payment.findFirstOrThrow({
    where: { order: { jobId: job.id } },
  });
  const privateUrl = `/api/media/${payment.evidenceAssetId}`;
  expect((await page.request.get(privateUrl)).status()).toBe(200);
  const anonymous = await browser.newContext();
  await noAnalytics(anonymous);
  expect(
    (
      await anonymous.request.get(`http://localhost:3000${privateUrl}`)
    ).status(),
  ).toBe(404);

  await admin.goto("/admin/pembayaran");
  const paymentCard = admin.locator("article").filter({
    has: admin.getByRole("heading", { name: job.title, exact: true }),
  });
  await paymentCard.getByRole("button", { name: "Simpan verifikasi" }).click();
  await expect(paymentCard.getByText("PAID", { exact: false })).toBeVisible();
  await admin.goto(`/admin/lowongan/${job.id}`);
  expect(
    (
      await new AxeBuilder({ page: admin })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await admin.getByRole("button", { name: "Simpan keputusan" }).click();
  await expect(
    admin.getByRole("button", { name: "Terbitkan lowongan", exact: true }),
  ).toBeVisible();
  await admin
    .getByRole("button", { name: "Terbitkan lowongan", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await db.job.findUniqueOrThrow({ where: { id: job.id } })).status,
    )
    .toBe("PUBLISHED");
  expect(await db.autopostJob.count({ where: { jobId: job.id } })).toBe(1);

  const candidate = await anonymous.newPage();
  await candidate.goto(`/lowongan/${job.slug}`);
  await expect(
    candidate.getByRole("heading", { name: job.title, exact: true }),
  ).toBeVisible();
  await expect(
    candidate.locator('script[type="application/ld+json"]'),
  ).toHaveCount(1);
  await candidate
    .getByRole("link", { name: "Lamar sekarang", exact: true })
    .click();
  await candidate
    .getByLabel("Nama lengkap", { exact: true })
    .fill("Ayu Journey");
  await candidate.getByLabel("Email kandidat").fill("ayu-journey@example.test");
  await candidate.getByLabel("Nomor telepon kandidat").fill("628123456780");
  await candidate
    .getByLabel("Surat pengantar")
    .fill(
      "Saya tertarik dengan pekerjaan ini dan mempunyai pengalaman barista selama dua tahun.",
    );
  await candidate.getByLabel("CV (opsional)").setInputFiles(await imageFile());
  await candidate.getByLabel("Saya menyetujui pemrosesan").check();
  await candidate
    .getByRole("button", { name: "Kirim lamaran", exact: true })
    .click();
  await expect(candidate.getByRole("status")).toContainText(
    "Lamaran berhasil dikirim",
  );
  await page.goto("/dashboard/kandidat");
  await expect(
    page.getByRole("heading", { name: "Ayu Journey", exact: true }),
  ).toBeVisible();
  const application = await db.jobApplication.findFirstOrThrow({
    where: { jobId: job.id },
  });
  expect(
    (
      await page.request.get(`/api/media/${application.resumeAssetId}`)
    ).status(),
  ).toBe(200);
  expect(
    (
      await anonymous.request.get(
        `http://localhost:3000/api/media/${application.resumeAssetId}`,
      )
    ).status(),
  ).toBe(404);

  const otherContext = await browser.newContext();
  await noAnalytics(otherContext);
  const other = await otherContext.newPage();
  await login(other, "other@example.test");
  expect(
    (
      await other.request.get(`/api/media/${application.resumeAssetId}`)
    ).status(),
  ).toBe(404);
  expect((await other.request.get(privateUrl)).status()).toBe(404);

  await candidate
    .getByText("Laporkan lowongan bermasalah", { exact: true })
    .click();
  await candidate
    .getByLabel("Detail laporan")
    .fill(
      "Perekrut meminta biaya pendaftaran sebelum kandidat dapat mengikuti wawancara.",
    );
  await candidate
    .getByRole("button", { name: "Kirim laporan", exact: true })
    .click();
  await expect(candidate.getByRole("status").last()).toContainText(
    "Laporan diterima",
  );
  await admin.goto("/admin/laporan");
  await admin
    .getByLabel("Catatan penyelesaian")
    .fill("Informasi laporan diverifikasi. Lowongan ditarik.");
  await admin.getByLabel("Tarik lowongan").check();
  await admin.getByRole("button", { name: "Selesaikan laporan" }).click();
  await expect(
    admin.getByText(/Selesai: Informasi laporan diverifikasi/),
  ).toBeVisible();
  expect(
    (
      await anonymous.request.get(`http://localhost:3000/lowongan/${job.slug}`)
    ).status(),
  ).toBe(404);
  expect(
    (
      await anonymous.request.get(
        `http://localhost:3000/lowongan/${job.slug}/lamar`,
      )
    ).status(),
  ).toBe(410);

  await admin.goto("/admin/akun");
  const accountForm = admin.locator("form").filter({
    has: admin.getByRole("heading", { name: "Made Journey", exact: true }),
  });
  await accountForm.getByLabel("Tangguhkan akun").check();
  await accountForm
    .getByRole("button", { name: "Perbarui status akun" })
    .click();
  await expect(accountForm.getByRole("status")).toContainText("berhasil");
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/masuk/);
  await Promise.all([
    adminContext.close(),
    anonymous.close(),
    otherContext.close(),
  ]);
});

test("expired pages keep safe metadata but no application controls or JobPosting markup", async ({
  page,
  context,
}) => {
  await noAnalytics(context);
  await db.job.update({
    where: { slug: "accounting-intern-sanur" },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  await page.goto("/lowongan/accounting-intern-sanur");
  await expect(page.getByRole("status")).toContainText("telah berakhir");
  await expect(page.getByRole("link", { name: "Lamar sekarang" })).toHaveCount(
    0,
  );
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(
    0,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  expect(
    (
      await page.request.get("/lowongan/accounting-intern-sanur/lamar")
    ).status(),
  ).toBe(410);
});

test("external application methods validate publication before redirecting and operational routes stay protected", async ({
  page,
  context,
}) => {
  await noAnalytics(context);
  const slug = "sales-property-canggu";
  for (const [method, target, expected] of [
    ["WHATSAPP", "628123456789", "https://wa.me/628123456789"],
    ["EMAIL", "recruiter@example.com", "mailto:recruiter%40example.com"],
    ["EXTERNAL", "https://example.com/careers", "https://example.com/careers"],
  ]) {
    await db.job.update({
      where: { slug },
      data: { applicationMethod: method, applicationTarget: target },
    });
    const response = await page.request.get(`/lowongan/${slug}/lamar`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(303);
    expect(response.headers().location).toContain(expected);
  }
  const health = await page.request.get("/api/health");
  expect(health.ok()).toBe(true);
  expect(health.headers()["x-frame-options"]).toBe("DENY");
  expect((await page.request.post("/api/cron")).status()).toBe(401);
  expect(
    (await page.request.post("/api/webhooks/zernio", { data: {} })).status(),
  ).toBe(503);
  expect(
    (await page.request.post("/api/webhooks/midtrans", { data: {} })).status(),
  ).toBe(503);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/masuk/);
});

test("optional analytics requires consent and preserves only approved attribution labels", async ({
  page,
}) => {
  const count = async () =>
    (
      await db.funnelMetric.aggregate({
        where: { event: "detail", source: "instagram" },
        _sum: { count: true },
      })
    )._sum.count ?? 0;
  const before = await count();
  await page.goto(
    "/lowongan/barista-ubud?utm_source=instagram&utm_medium=social&utm_campaign=job",
  );
  await page
    .getByRole("button", { name: "Tolak analitik", exact: true })
    .click();
  expect(await count()).toBe(before);
  await page
    .getByRole("button", { name: /Analitik opsional: nonaktif/ })
    .click();
  await expect.poll(count).toBe(before + 1);
  await page.getByRole("button", { name: /Analitik opsional: aktif/ }).click();
  await page.reload();
  expect(await count()).toBe(before + 1);
});

test("critical public and employer/admin screens are accessible at desktop and mobile widths", async ({
  browser,
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await noAnalytics(context);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/lowongan",
      "/lowongan/frontend-engineer-bali",
      "/perusahaan",
      "/masuk",
      "/daftar",
      "/hak-data",
    ]) {
      await page.goto(path);
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(result.violations, `${path} at ${width}px`).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      ).toBe(true);
      if (path === "/lowongan")
        await page.screenshot({
          path: `artifacts/search-${width}.png`,
          fullPage: true,
        });
    }
  }
  await login(page, "employer@example.test");
  await page.goto("/dashboard/lowongan/baru");
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  const adminContext = await browser.newContext();
  await noAnalytics(adminContext);
  const admin = await adminContext.newPage();
  await login(admin, "admin@example.test");
  await admin.goto("/admin/pengaturan");
  expect(
    (
      await new AxeBuilder({ page: admin })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await adminContext.close();
});
