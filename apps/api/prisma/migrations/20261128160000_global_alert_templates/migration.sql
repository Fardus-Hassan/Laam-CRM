CREATE TABLE "GlobalAlertTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "bodyHtml" TEXT NOT NULL,
    "dismissMode" TEXT NOT NULL,
    "audienceAll" BOOLEAN NOT NULL DEFAULT true,
    "teamIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "roleIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "systemRoles" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "userIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlobalAlertTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GlobalAlertTemplate_organizationId_name_key" ON "GlobalAlertTemplate"("organizationId", "name");
CREATE INDEX "GlobalAlertTemplate_organizationId_createdAt_idx" ON "GlobalAlertTemplate"("organizationId", "createdAt");

ALTER TABLE "GlobalAlertTemplate" ADD CONSTRAINT "GlobalAlertTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GlobalAlertTemplate" ADD CONSTRAINT "GlobalAlertTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
