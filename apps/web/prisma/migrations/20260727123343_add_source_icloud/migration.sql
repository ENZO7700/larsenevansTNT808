-- CreateEnum
CREATE TYPE "SourceKind" AS ENUM ('icloud_drive');

-- CreateEnum
CREATE TYPE "EndpointAgentType" AS ENUM ('wordpress_php', 'macos_native', 'ios_native');

-- CreateEnum
CREATE TYPE "IcloudSyncMode" AS ENUM ('local_only', 'include_evicted_placeholders');

-- CreateEnum
CREATE TYPE "IcloudPlatform" AS ENUM ('macos', 'ios', 'ipados');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AgentJobType" ADD VALUE 'source_scan';
ALTER TYPE "AgentJobType" ADD VALUE 'source_quarantine_apply';
ALTER TYPE "AgentJobType" ADD VALUE 'source_quarantine_restore';

-- CreateTable
CREATE TABLE "Source" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "kind" "SourceKind" NOT NULL,
    "name" TEXT NOT NULL,
    "operationalMode" "SiteOperationalMode" NOT NULL DEFAULT 'report_only',
    "agentType" "EndpointAgentType" NOT NULL,
    "capabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sourceSecretHash" TEXT,
    "sourceSecretEnc" TEXT,
    "agentVersion" TEXT,
    "lastHeartbeatAt" TIMESTAMP(3),
    "pairingCodeHash" TEXT,
    "pairingExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceIcloudProfile" (
    "sourceId" UUID NOT NULL,
    "deviceId" TEXT NOT NULL,
    "platform" "IcloudPlatform" NOT NULL DEFAULT 'macos',
    "icloudAccountHash" TEXT,
    "roots" TEXT[],
    "syncMode" "IcloudSyncMode" NOT NULL DEFAULT 'local_only',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceIcloudProfile_pkey" PRIMARY KEY ("sourceId")
);

-- CreateIndex
CREATE INDEX "Source_tenantId_idx" ON "Source"("tenantId");

-- CreateIndex
CREATE INDEX "Source_tenantId_kind_idx" ON "Source"("tenantId", "kind");

-- AddForeignKey
ALTER TABLE "Source" ADD CONSTRAINT "Source_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceIcloudProfile" ADD CONSTRAINT "SourceIcloudProfile_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;

