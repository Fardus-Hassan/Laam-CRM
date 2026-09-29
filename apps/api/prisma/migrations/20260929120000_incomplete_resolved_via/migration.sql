ALTER TABLE "Order" ADD COLUMN "incompleteResolvedVia" TEXT;

UPDATE "Order"
SET "incompleteResolvedVia" = CASE
  WHEN "notes" LIKE '%Website submit · ext #%' THEN 'customer'
  ELSE 'team'
END
WHERE "incompleteResolvedAt" IS NOT NULL;
