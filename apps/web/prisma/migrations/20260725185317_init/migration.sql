-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('owner', 'admin', 'analyst', 'viewer', 'readonly');

-- CreateEnum
CREATE TYPE "ScanProfile" AS ENUM ('quick', 'standard', 'deep');

-- CreateEnum
CREATE TYPE "ScanJobStatus" AS ENUM ('queued', 'assigned', 'running', 'enriching', 'triaging', 'completed', 'failed', 'cancelled', 'partial');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('planned', 'verified', 'failed', 'unavailable', 'not_checked');

-- CreateEnum
CREATE TYPE "Verdict" AS ENUM ('informational', 'suspicious', 'high_risk', 'confirmed_malicious');

-- CreateEnum
CREATE TYPE "FindingReviewState" AS ENUM ('new', 'investigating', 'benign', 'accepted_risk', 'remediation_pending', 'resolved');

-- CreateEnum
CREATE TYPE "ProviderLicenseMode" AS ENUM ('disabled', 'community', 'commercial');

-- CreateEnum
CREATE TYPE "AgentJobType" AS ENUM ('scan', 'quarantine_apply', 'quarantine_restore');

-- CreateEnum
CREATE TYPE "SiteOperationalMode" AS ENUM ('report_only', 'normal', 'maintenance');

-- CreateEnum
CREATE TYPE "QuarantineStatus" AS ENUM ('pending_approval', 'approved', 'applied', 'conflict', 'restore_pending', 'restored', 'failed', 'cancelled');

-- CreateTable
CREATE TABLE "Tenant" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'analyst',
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Site" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "siteUrl" TEXT,
    "siteSecretHash" TEXT,
    "siteSecretEnc" TEXT,
    "agentVersion" TEXT,
    "phpVersion" TEXT,
    "wordpressVersion" TEXT,
    "lastHeartbeatAt" TIMESTAMP(3),
    "lastScanAt" TIMESTAMP(3),
    "operationalMode" "SiteOperationalMode" NOT NULL DEFAULT 'report_only',
    "pairingCodeHash" TEXT,
    "pairingExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentNonce" (
    "id" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "nonce" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentNonce_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScanJob" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "profile" "ScanProfile" NOT NULL DEFAULT 'standard',
    "status" "ScanJobStatus" NOT NULL DEFAULT 'queued',
    "rulesVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "createdById" UUID,
    "assignedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "checkpoint" JSONB,
    "errorMessage" TEXT,
    "fileCount" INTEGER,
    "findingCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScanJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobEvent" (
    "id" UUID NOT NULL,
    "scanJobId" UUID NOT NULL,
    "eventType" TEXT NOT NULL,
    "message" TEXT,
    "progress" JSONB,
    "checkpoint" JSONB,
    "idempotencyKey" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Finding" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "scanJobId" UUID NOT NULL,
    "clientFindingKey" TEXT NOT NULL,
    "relativePath" TEXT NOT NULL,
    "sha256" TEXT,
    "previousSha256" TEXT,
    "fileSize" INTEGER,
    "mtimeMs" BIGINT,
    "category" TEXT,
    "verdict" "Verdict" NOT NULL DEFAULT 'suspicious',
    "reviewState" "FindingReviewState" NOT NULL DEFAULT 'new',
    "reviewReason" TEXT,
    "score" DOUBLE PRECISION,
    "evidence" JSONB NOT NULL,
    "snippetRedacted" TEXT,
    "aiTriage" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Finding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderVerdictRow" (
    "id" UUID NOT NULL,
    "findingId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "observable" TEXT NOT NULL,
    "hash" TEXT,
    "verdict" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION,
    "labels" JSONB,
    "observedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "licenseMode" "ProviderLicenseMode" NOT NULL,
    "sourceReference" TEXT,
    "rawDigest" TEXT,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'not_checked',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderVerdictRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderCache" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentJob" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "type" "AgentJobType" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "scanJobId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AgentJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuarantineRecord" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "siteId" UUID NOT NULL,
    "findingId" UUID NOT NULL,
    "relativePath" TEXT NOT NULL,
    "expectedSha256" TEXT NOT NULL,
    "actualSha256" TEXT,
    "status" "QuarantineStatus" NOT NULL DEFAULT 'pending_approval',
    "reason" TEXT,
    "approvedById" UUID,
    "approvedAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "restoredAt" TIMESTAMP(3),
    "conflictNote" TEXT,
    "quarantineToken" TEXT,
    "agentJobId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuarantineRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "requestId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyKey" (
    "id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "response" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "User_tenantId_email_key" ON "User"("tenantId", "email");

-- CreateIndex
CREATE INDEX "Site_tenantId_idx" ON "Site"("tenantId");

-- CreateIndex
CREATE INDEX "AgentNonce_expiresAt_idx" ON "AgentNonce"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentNonce_siteId_nonce_key" ON "AgentNonce"("siteId", "nonce");

-- CreateIndex
CREATE INDEX "ScanJob_tenantId_siteId_idx" ON "ScanJob"("tenantId", "siteId");

-- CreateIndex
CREATE INDEX "ScanJob_siteId_status_idx" ON "ScanJob"("siteId", "status");

-- CreateIndex
CREATE INDEX "JobEvent_scanJobId_occurredAt_idx" ON "JobEvent"("scanJobId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobEvent_scanJobId_idempotencyKey_key" ON "JobEvent"("scanJobId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "Finding_tenantId_siteId_reviewState_idx" ON "Finding"("tenantId", "siteId", "reviewState");

-- CreateIndex
CREATE INDEX "Finding_siteId_verdict_idx" ON "Finding"("siteId", "verdict");

-- CreateIndex
CREATE UNIQUE INDEX "Finding_scanJobId_clientFindingKey_key" ON "Finding"("scanJobId", "clientFindingKey");

-- CreateIndex
CREATE INDEX "ProviderVerdictRow_findingId_provider_idx" ON "ProviderVerdictRow"("findingId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderVerdictRow_findingId_provider_observable_key" ON "ProviderVerdictRow"("findingId", "provider", "observable");

-- CreateIndex
CREATE INDEX "ProviderCache_expiresAt_idx" ON "ProviderCache"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderCache_tenantId_provider_cacheKey_key" ON "ProviderCache"("tenantId", "provider", "cacheKey");

-- CreateIndex
CREATE INDEX "AgentJob_siteId_status_createdAt_idx" ON "AgentJob"("siteId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AgentJob_tenantId_idx" ON "AgentJob"("tenantId");

-- CreateIndex
CREATE INDEX "QuarantineRecord_tenantId_siteId_status_idx" ON "QuarantineRecord"("tenantId", "siteId", "status");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_createdAt_idx" ON "AuditLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "IdempotencyKey_expiresAt_idx" ON "IdempotencyKey"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "IdempotencyKey_scope_key_key" ON "IdempotencyKey"("scope", "key");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentNonce" ADD CONSTRAINT "AgentNonce_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScanJob" ADD CONSTRAINT "ScanJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScanJob" ADD CONSTRAINT "ScanJob_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobEvent" ADD CONSTRAINT "JobEvent_scanJobId_fkey" FOREIGN KEY ("scanJobId") REFERENCES "ScanJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_scanJobId_fkey" FOREIGN KEY ("scanJobId") REFERENCES "ScanJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderVerdictRow" ADD CONSTRAINT "ProviderVerdictRow_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "Finding"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderCache" ADD CONSTRAINT "ProviderCache_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentJob" ADD CONSTRAINT "AgentJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentJob" ADD CONSTRAINT "AgentJob_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentJob" ADD CONSTRAINT "AgentJob_scanJobId_fkey" FOREIGN KEY ("scanJobId") REFERENCES "ScanJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuarantineRecord" ADD CONSTRAINT "QuarantineRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuarantineRecord" ADD CONSTRAINT "QuarantineRecord_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuarantineRecord" ADD CONSTRAINT "QuarantineRecord_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "Finding"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

