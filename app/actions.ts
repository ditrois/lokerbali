"use server";

import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import type { ActionState } from "@/lib/action-state";
import {
  consumeAccountToken,
  registerAccount,
  requestAccountToken,
} from "@/lib/accounts";
import { storeAsset } from "@/lib/assets";
import { confirmDataRights, requestDataRights } from "@/lib/data-rights";
import {
  checkout,
  deleteDraft,
  publicJobWhere,
  publishJob,
  reopenManualOrder,
  reportJob,
  resolveReport,
  reviewJob,
  reviewPayment,
  saveCompany,
  saveJob,
  savePlan,
  submitApplication,
  submitForReview,
  submitPaymentEvidence,
  suspendUser,
  verifyCompany,
} from "@/lib/marketplace";
import {
  saveSocialChannel,
  schedulePublication,
  setRetentionHold,
  updateCatalogue,
  updateSettings,
} from "@/lib/operations";
import { midtransGateway } from "@/lib/payments/midtrans";
import {
  createGatewayInvoice,
  enableManualFallback,
  reconcileGatewayStatus,
} from "@/lib/payments/service";
import { requireUser } from "@/lib/session";
import {
  DomainError,
  rateLimit,
  requireActor,
  transaction,
} from "@/lib/security";
import { reconcileSocialResult, retryAutopost } from "@/lib/social/worker";
import { zernioProvider } from "@/lib/social/zernio";
import { candidateInput } from "@/lib/validation";

const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
const checked = (form: FormData, key: string) => form.get(key) === "on";
async function networkLimit(scope: string, count: number, window = 60_000) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "local";
  await rateLimit(db, scope, ip, count, window);
}
async function execute(
  operation: () => Promise<string | void>,
  success = "Perubahan berhasil disimpan.",
): Promise<ActionState> {
  let destination: string | void;
  try {
    destination = await operation();
  } catch (cause) {
    if (cause instanceof DomainError)
      return { ok: false, message: cause.message };
    if (cause instanceof z.ZodError)
      return {
        ok: false,
        message: "Periksa kolom yang wajib diisi.",
        fields: z.flattenError(cause).fieldErrors as Record<string, string[]>,
      };
    if (
      cause instanceof Prisma.PrismaClientKnownRequestError &&
      cause.code === "P2002"
    )
      return {
        ok: false,
        message: "Data tersebut sudah ada. Muat ulang halaman.",
      };
    // Redirects are thrown by Next.js, including protected-route redirects.
    if (
      cause instanceof Error &&
      "digest" in cause &&
      String(cause.digest).startsWith("NEXT_REDIRECT")
    )
      throw cause;
    console.error(JSON.stringify({ event: "action.failed" }));
    return {
      ok: false,
      message: "Permintaan belum dapat diproses. Silakan coba lagi.",
    };
  }
  for (const path of ["/", "/lowongan", "/dashboard", "/admin"])
    revalidatePath(path, "layout");
  if (destination) redirect(destination);
  return { ok: true, message: success };
}
async function fileInput(form: FormData, name: string) {
  const file = form.get(name);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 5 * 1024 * 1024)
    throw new DomainError("Ukuran berkas maksimum 5 MB.");
  return { data: Buffer.from(await file.arrayBuffer()), mimeType: file.type };
}

export async function registerAction(_: ActionState, form: FormData) {
  return execute(async () => {
    await networkLimit("register-ip", 10, 60 * 60_000);
    await registerAccount(db, {
      name: value(form, "name"),
      email: value(form, "email"),
      password: String(form.get("password") ?? ""),
      consent: checked(form, "consent"),
    });
  }, "Jika alamat ini dapat didaftarkan, email verifikasi akan dikirim. Periksa kotak masuk Anda.");
}
export async function loginAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await networkLimit("login-ip", 40, 15 * 60_000);
    await signIn("credentials", {
      email: value(form, "email"),
      password: String(form.get("password") ?? ""),
      redirectTo: "/dashboard",
    });
    return { ok: true, message: "Berhasil masuk." };
  } catch (cause) {
    if (cause instanceof AuthError)
      return {
        ok: false,
        message:
          "Email atau kata sandi tidak sesuai, atau akun belum diverifikasi.",
      };
    if (cause instanceof DomainError)
      return { ok: false, message: cause.message };
    throw cause;
  }
}
export async function logoutAction() {
  await signOut({ redirectTo: "/masuk" });
}
export async function tokenRequestAction(
  purpose: "VERIFY" | "RESET",
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    await networkLimit("token-ip", 10, 60 * 60_000);
    await requestAccountToken(db, value(form, "email"), purpose);
  }, "Jika akun memenuhi syarat, tautan akan dikirim melalui email.");
}
export async function tokenConsumeAction(
  purpose: "VERIFY" | "RESET",
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    await networkLimit("token-consume", 30);
    await consumeAccountToken(
      db,
      value(form, "token"),
      purpose,
      purpose === "RESET" ? String(form.get("password") ?? "") : undefined,
    );
    return "/masuk?verified=1";
  });
}
export async function companyAction(_: ActionState, form: FormData) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    let logoAssetId = value(form, "logoAssetId") || undefined;
    const file = await fileInput(form, "logo");
    if (file) {
      await rateLimit(db, "upload", user.id, 10);
      logoAssetId = (
        await storeAsset(db, { ...file, ownerId: user.id, purpose: "LOGO" })
      ).id;
    }
    await saveCompany(db, user.id, {
      name: value(form, "name"),
      legalName: value(form, "legalName"),
      description: value(form, "description"),
      email: value(form, "email"),
      phone: value(form, "phone"),
      website: value(form, "companyWebsite"),
      address: value(form, "address"),
      logoAssetId,
    });
  }, "Profil disimpan. Perubahan profil akan diperiksa kembali oleh admin.");
}
export async function jobAction(
  id: string | null,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    const salary = (name: string) =>
      value(form, name) ? Number(value(form, name)) : null;
    const job = await saveJob(
      db,
      user.id,
      {
        title: value(form, "title"),
        summary: value(form, "summary"),
        description: value(form, "description"),
        qualifications: value(form, "qualifications"),
        region: value(form, "region"),
        category: value(form, "category"),
        workType: value(form, "workType"),
        workplace: value(form, "workplace"),
        experience: value(form, "experience"),
        salaryMin: salary("salaryMin"),
        salaryMax: salary("salaryMax"),
        applicationMethod: value(form, "applicationMethod"),
        applicationTarget: value(form, "applicationTarget"),
        noCandidateFees: checked(form, "noCandidateFees"),
      },
      id ?? undefined,
      Number(value(form, "revision")),
    );
    return `/dashboard/lowongan/${job.id}`;
  });
}
export async function checkoutAction(
  jobId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    const order = await checkout(
      db,
      user.id,
      jobId,
      value(form, "planId"),
      value(form, "refundPolicySeenHash"),
    );
    return `/dashboard/order/${order.id}`;
  });
}
export async function evidenceAction(
  orderId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    const order = await db.order.findFirst({
      where: { id: orderId, employer: { userId: user.id } },
    });
    if (!order) throw new DomainError("Order tidak ditemukan.");
    await rateLimit(db, "upload", user.id, 10);
    const file = await fileInput(form, "evidence");
    if (!file) throw new DomainError("Pilih berkas bukti pembayaran.");
    const asset = await storeAsset(db, {
      ...file,
      purpose: "PAYMENT",
      ownerId: user.id,
    });
    await submitPaymentEvidence(db, user.id, orderId, asset.id);
  }, "Bukti pembayaran diterima dan menunggu pemeriksaan admin.");
}
export async function invoiceAction(
  orderId: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    return createGatewayInvoice(db, user.id, orderId, midtransGateway());
  });
}
export async function submitReviewAction(
  jobId: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    await submitForReview(db, user.id, jobId);
  });
}
export async function applicationAction(
  jobId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    await networkLimit("apply-ip", 10, 60 * 60_000);
    const input = candidateInput.parse({
      name: value(form, "name"),
      email: value(form, "email"),
      phone: value(form, "phone"),
      coverLetter: value(form, "coverLetter"),
      consent: checked(form, "consent"),
      website: value(form, "website"),
    });
    if (
      !(await db.job.findFirst({
        where: {
          id: jobId,
          ...publicJobWhere(),
          applicationMethod: "INTERNAL",
        },
        select: { id: true },
      }))
    )
      throw new DomainError("Lowongan sudah tidak menerima lamaran.");
    const file = await fileInput(form, "resume");
    const asset = file
      ? await storeAsset(db, { ...file, purpose: "RESUME", jobId })
      : null;
    await submitApplication(db, jobId, input, asset?.id);
  }, "Lamaran berhasil dikirim. Periksa email untuk konfirmasi.");
}
export async function reportAction(
  jobId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    await networkLimit("report-ip", 5, 60 * 60_000);
    await reportJob(db, jobId, {
      reason: value(form, "reason"),
      details: value(form, "details"),
      website: value(form, "website"),
    });
  }, "Laporan diterima dan akan ditinjau tim kami.");
}
export async function applicationStatusAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    const status = z
      .enum(["NEW", "REVIEWED", "SHORTLISTED", "REJECTED"])
      .parse(value(form, "status"));
    await transaction(db, async (tx) => {
      await requireActor(tx, user.id, "EMPLOYER");
      const result = await tx.jobApplication.updateMany({
        where: {
          id,
          anonymizedAt: null,
          job: { employer: { userId: user.id } },
        },
        data: { status },
      });
      if (!result.count) throw new DomainError("Lamaran tidak ditemukan.");
    });
  });
}
export async function adminJobReviewAction(
  jobId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await reviewJob(
      db,
      user.id,
      jobId,
      z.enum(["APPROVE", "REVISION", "REJECT"]).parse(value(form, "decision")),
      value(form, "notes"),
      Number(value(form, "revision")),
    );
  });
}
export async function publishAction(
  jobId: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await publishJob(db, user.id, jobId, new Date(), true);
  });
}
export async function paymentReviewAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await reviewPayment(
      db,
      user.id,
      id,
      value(form, "decision") === "APPROVE",
      value(form, "reason"),
    );
  });
}
export async function companyReviewAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await verifyCompany(
      db,
      user.id,
      id,
      checked(form, "verified"),
      checked(form, "active"),
    );
  });
}
export async function suspensionAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await suspendUser(db, user.id, id, checked(form, "suspended"));
  });
}
export async function reportResolutionAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await resolveReport(
      db,
      user.id,
      id,
      checked(form, "takedown"),
      value(form, "notes"),
    );
  });
}
export async function planAction(
  id: string | null,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await savePlan(
      db,
      user.id,
      {
        name: value(form, "name"),
        price: Number(value(form, "price")),
        durationDays: Number(value(form, "durationDays")),
        description: value(form, "description"),
        benefits: value(form, "benefits")
          .split("\n")
          .map((v) => v.trim())
          .filter(Boolean),
        active: checked(form, "active"),
        featured: checked(form, "featured"),
        urgent: checked(form, "urgent"),
      },
      id ?? undefined,
    );
  });
}
export async function catalogueAction(
  type: "region" | "category",
  id: string | null,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await updateCatalogue(db, user.id, type, {
      id: id ?? undefined,
      name: value(form, "name"),
      slug: value(form, "slug"),
      active: checked(form, "active"),
    });
  });
}
export async function settingsAction(_: ActionState, form: FormData) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await updateSettings(db, user.id, {
      checkoutEnabled: checked(form, "checkoutEnabled"),
      manualPaymentInstructions: value(form, "manualPaymentInstructions"),
      refundPolicy: value(form, "refundPolicy"),
      contactEmail: value(form, "contactEmail"),
      requireCompanyVerification: checked(form, "requireCompanyVerification"),
      requireSalary: checked(form, "requireSalary"),
      defaultApplicationMethod: value(form, "defaultApplicationMethod"),
    });
  });
}
export async function channelAction(
  id: string | null,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await saveSocialChannel(
      db,
      user.id,
      {
        id: id ?? undefined,
        key: value(form, "key"),
        name: value(form, "name"),
        accountId: value(form, "accountId"),
        platform: value(form, "platform"),
        active: checked(form, "active"),
      },
      zernioProvider(),
    );
  });
}
export async function autopostRetryAction(
  id: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await retryAutopost(db, user.id, id);
  });
}
export async function gatewayReconcileAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    if (checked(form, "manualFallback"))
      await enableManualFallback(db, user.id, id, midtransGateway());
    else {
      const order = await db.order.findUniqueOrThrow({ where: { id } });
      if (order.gatewayOrderId)
        await reconcileGatewayStatus(
          db,
          await midtransGateway().status(order.gatewayOrderId),
        );
    }
  });
}
export async function dataRequestAction(_: ActionState, form: FormData) {
  return execute(async () => {
    await networkLimit("data-rights-ip", 5, 60 * 60_000);
    await requestDataRights(db, {
      email: value(form, "email"),
      kind: value(form, "kind"),
    });
  }, "Jika data tersedia, tautan konfirmasi akan dikirim ke alamat email Anda.");
}
export async function deleteDataAction(_: ActionState, form: FormData) {
  return execute(async () => {
    await confirmDataRights(db, value(form, "token"), "DELETE");
  }, "Permintaan diproses. Data lamaran dihapus identitasnya dan akun terkait ditutup sesuai kebijakan retensi.");
}
export async function scheduleAction(
  jobId: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    const when = value(form, "when");
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when))
      throw new DomainError("Pilih waktu yang valid.");
    await schedulePublication(db, user.id, jobId, new Date(`${when}:00+08:00`));
  });
}
export async function disableChannelAction(
  id: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await transaction(db, async (tx) => {
      await requireActor(tx, user.id, "ADMIN");
      await tx.socialChannel.update({ where: { id }, data: { active: false } });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "SOCIAL_CHANNEL_DISABLED",
          entityType: "SocialChannel",
          entityId: id,
        },
      });
    });
  });
}
export async function deleteDraftAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("EMPLOYER");
    if (!checked(form, "confirmDelete"))
      throw new DomainError("Konfirmasi penghapusan draft diperlukan.");
    await deleteDraft(db, user.id, id);
    return "/dashboard";
  });
}
export async function reopenOrderAction(
  id: string,
  _: ActionState,
  _form: FormData,
) {
  void _form;
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await reopenManualOrder(db, user.id, id);
  });
}
export async function holdAction(
  entity: "APPLICATION" | "PAYMENT" | "USER",
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    await setRetentionHold(
      db,
      user.id,
      entity,
      id,
      checked(form, "hold"),
      z
        .enum(["LEGAL_DISPUTE", "SECURITY_INVESTIGATION", "RESOLVED"])
        .parse(value(form, "reason")),
    );
  });
}
export async function reconcileResultAction(
  id: string,
  _: ActionState,
  form: FormData,
) {
  return execute(async () => {
    const user = await requireUser("ADMIN");
    if (!checked(form, "confirmResult"))
      throw new DomainError(
        "Konfirmasikan bahwa hasil provider ini telah diperiksa.",
      );
    await reconcileSocialResult(
      db,
      user.id,
      id,
      value(form, "postId"),
      zernioProvider(),
    );
  });
}
