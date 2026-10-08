CREATE TABLE "MetaCapiDeliveries" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetaCapiDeliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MetaCapiDeliveries_organizationId_eventId_key" ON "MetaCapiDeliveries"("organizationId", "eventId");
CREATE INDEX "MetaCapiDeliveries_status_updatedAt_idx" ON "MetaCapiDeliveries"("status", "updatedAt");

ALTER TABLE "MetaCapiDeliveries" ADD CONSTRAINT "MetaCapiDeliveries_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
