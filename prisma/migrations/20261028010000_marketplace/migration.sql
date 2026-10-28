-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "retentionProcessedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AutopostJob" ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "leaseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "lockToken" TEXT,
ADD COLUMN     "snapshot" JSONB;

-- AlterTable
ALTER TABLE "AutopostResult" ADD COLUMN     "accountIdSnapshot" TEXT,
ADD COLUMN     "captionSnapshot" TEXT,
ADD COLUMN     "firstAttemptAt" TIMESTAMP(3),
ADD COLUMN     "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN     "nextAttemptAt" TIMESTAMP(3),
ADD COLUMN     "platformSnapshot" TEXT,
ADD COLUMN     "providerState" TEXT,
ADD COLUMN     "requiresReconciliation" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "EmailDelivery" ADD COLUMN     "firstAttemptAt" TIMESTAMP(3),
ADD COLUMN     "lockToken" TEXT,
ADD COLUMN     "lockedAt" TIMESTAMP(3),
ADD COLUMN     "payloadEncrypted" TEXT,
ADD COLUMN     "terminalAt" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "approvedRevision" INTEGER,
ADD COLUMN     "experience" TEXT NOT NULL DEFAULT 'Semua tingkat',
ADD COLUMN     "expiryReminderSentAt" TIMESTAMP(3),
ADD COLUMN     "qualifications" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scheduleError" TEXT,
ADD COLUMN     "scheduledFor" TIMESTAMP(3),
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "takenDownAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "JobReport" ADD COLUMN     "resolution" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "resolvedBy" TEXT;

-- AlterTable
ALTER TABLE "ModerationReview" ADD COLUMN     "actorId" TEXT,
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "featuredSnapshot" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gatewayOrderId" TEXT,
ADD COLUMN     "gatewayStatus" TEXT,
ADD COLUMN     "gatewayToken" TEXT,
ADD COLUMN     "gatewayUrl" TEXT,
ADD COLUMN     "invoiceExpiresAt" TIMESTAMP(3),
ADD COLUMN     "lastReconciledAt" TIMESTAMP(3),
ADD COLUMN     "manualFallbackEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "urgentSnapshot" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "decisionReason" TEXT,
ADD COLUMN     "evidenceAssetId" TEXT,
ADD COLUMN     "evidencePurgedAt" TIMESTAMP(3),
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "providerReference" TEXT,
ADD COLUMN     "retentionHold" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "verifiedBy" TEXT;

-- AlterTable
ALTER TABLE "PostingPlan" ADD COLUMN     "benefits" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "urgent" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SocialChannel" ADD COLUMN     "accountId" TEXT,
ADD COLUMN     "platform" TEXT,
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ALTER COLUMN "active" SET DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "retentionHold" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AccountToken" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountToken_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "employerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "description" TEXT NOT NULL DEFAULT '',
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "address" TEXT NOT NULL DEFAULT '',
    "logoAssetId" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobApplication" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "coverLetter" TEXT,
    "resumeAssetId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "consentAt" TIMESTAMP(3) NOT NULL,
    "privacyVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "anonymizedAt" TIMESTAMP(3),
    "retentionHold" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "JobApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredAsset" (
    "id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "ownerId" TEXT,
    "jobId" TEXT,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA,
    "publicId" TEXT,
    "url" TEXT,
    "resourceType" TEXT,
    "temporary" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SocialAsset" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "publicationVersion" INTEGER NOT NULL,
    "variant" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "altText" TEXT NOT NULL,

    CONSTRAINT "SocialAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT,
    "subjectHash" TEXT,
    "purpose" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "anonymizedAt" TIMESTAMP(3),

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "subjectHash" TEXT,
    "emailEncrypted" TEXT,
    "tokenHash" TEXT,
    "expiresAt" TIMESTAMP(3),
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "DataRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "FunnelMetric" (
    "key" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "medium" TEXT NOT NULL DEFAULT '',
    "campaign" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "FunnelMetric_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SiteSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "checkoutEnabled" BOOLEAN NOT NULL DEFAULT false,
    "manualPaymentInstructions" TEXT NOT NULL DEFAULT '',
    "contactEmail" TEXT NOT NULL DEFAULT '',
    "requireCompanyVerification" BOOLEAN NOT NULL DEFAULT true,
    "requireSalary" BOOLEAN NOT NULL DEFAULT false,
    "defaultApplicationMethod" TEXT NOT NULL DEFAULT 'INTERNAL',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookReceipt" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookReceipt_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "AccountToken_userId_purpose_idx" ON "AccountToken"("userId", "purpose");

-- CreateIndex
CREATE INDEX "AccountToken_expiresAt_idx" ON "AccountToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Company_employerId_key" ON "Company"("employerId");

-- CreateIndex
CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");

-- CreateIndex
CREATE INDEX "JobApplication_updatedAt_idx" ON "JobApplication"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobApplication_jobId_email_key" ON "JobApplication"("jobId", "email");

-- CreateIndex
CREATE INDEX "StoredAsset_temporary_createdAt_idx" ON "StoredAsset"("temporary", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SocialAsset_jobId_publicationVersion_variant_key" ON "SocialAsset"("jobId", "publicationVersion", "variant");

-- CreateIndex
CREATE UNIQUE INDEX "ConsentRecord_applicationId_key" ON "ConsentRecord"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "DataRequest_tokenHash_key" ON "DataRequest"("tokenHash");

-- CreateIndex
CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");

-- CreateIndex
CREATE INDEX "FunnelMetric_day_event_idx" ON "FunnelMetric"("day", "event");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_idempotencyKey_key" ON "AuditLog"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AutopostJob_status_availableAt_idx" ON "AutopostJob"("status", "availableAt");

-- CreateIndex
CREATE INDEX "Job_status_expiresAt_publishedAt_idx" ON "Job"("status", "expiresAt", "publishedAt");

-- CreateIndex
CREATE INDEX "Job_region_category_idx" ON "Job"("region", "category");

-- CreateIndex
CREATE INDEX "Job_employerId_status_idx" ON "Job"("employerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Order_gatewayOrderId_key" ON "Order"("gatewayOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerReference_key" ON "Payment"("providerReference");

-- AddForeignKey
ALTER TABLE "AccountToken" ADD CONSTRAINT "AccountToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_employerId_fkey" FOREIGN KEY ("employerId") REFERENCES "EmployerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobApplication" ADD CONSTRAINT "JobApplication_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SocialAsset" ADD CONSTRAINT "SocialAsset_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Preserve the purchased package name and benefits for future plan edits.
ALTER TABLE "Order" ADD COLUMN "planNameSnapshot" TEXT NOT NULL DEFAULT '', ADD COLUMN "benefitsSnapshot" TEXT[] DEFAULT ARRAY[]::TEXT[];
