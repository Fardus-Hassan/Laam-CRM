CREATE TABLE "GlobalAlert" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "dismissMode" TEXT NOT NULL,
    "endsAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlobalAlert_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GlobalAlertDismissal" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GlobalAlertDismissal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GlobalAlert_organizationId_endedAt_idx" ON "GlobalAlert"("organizationId", "endedAt");
CREATE INDEX "GlobalAlert_organizationId_createdAt_idx" ON "GlobalAlert"("organizationId", "createdAt");
CREATE UNIQUE INDEX "GlobalAlertDismissal_alertId_userId_key" ON "GlobalAlertDismissal"("alertId", "userId");
CREATE INDEX "GlobalAlertDismissal_userId_idx" ON "GlobalAlertDismissal"("userId");

ALTER TABLE "GlobalAlert" ADD CONSTRAINT "GlobalAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GlobalAlert" ADD CONSTRAINT "GlobalAlert_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GlobalAlertDismissal" ADD CONSTRAINT "GlobalAlertDismissal_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "GlobalAlert"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GlobalAlertDismissal" ADD CONSTRAINT "GlobalAlertDismissal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
