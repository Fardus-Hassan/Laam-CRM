-- Incomplete orders: why an order is incomplete, when it entered, when it was recovered.
ALTER TABLE "Order" ADD COLUMN "externalStatus" TEXT;
ALTER TABLE "Order" ADD COLUMN "incompleteReason" TEXT;
ALTER TABLE "Order" ADD COLUMN "incompleteAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "incompleteResolvedAt" TIMESTAMP(3);

CREATE INDEX "Order_organizationId_incompleteAt_idx" ON "Order"("organizationId", "incompleteAt");

-- Backfill: orders sitting in Incomplete today.
UPDATE "Order"
SET "incompleteAt" = "createdAt",
    "incompleteReason" = CASE
      WHEN "notes" LIKE '%Source: incomplete checkout%' THEN 'pending_payment'
      ELSE 'other'
    END
WHERE "status" = 'incomplete' AND "incompleteAt" IS NULL;

-- Backfill: orders that left Incomplete earlier (from the status activity log).
WITH left_incomplete AS (
  SELECT DISTINCT ON (a."orderId")
    a."orderId",
    a."createdAt" AS left_at,
    split_part(a."description", ' → ', 2) AS next_status
  FROM "OrderActivity" a
  WHERE a."label" LIKE 'Status changed to %'
    AND a."description" LIKE 'incomplete → %'
  ORDER BY a."orderId", a."createdAt" ASC
)
UPDATE "Order" o
SET "incompleteAt" = o."createdAt",
    "incompleteReason" = COALESCE(o."incompleteReason", 'other'),
    "incompleteResolvedAt" = CASE
      WHEN split_part(l.next_status, ' ', 1) = 'cancelled' THEN NULL
      ELSE l.left_at
    END
FROM left_incomplete l
WHERE o."id" = l."orderId"
  AND o."incompleteAt" IS NULL
  AND o."status" <> 'incomplete';
