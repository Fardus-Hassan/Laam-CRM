-- Role-level "only orders assigned to me" visibility (default off — backward compatible)
ALTER TABLE "CustomRole" ADD COLUMN "orderAssignedOnly" BOOLEAN NOT NULL DEFAULT false;
