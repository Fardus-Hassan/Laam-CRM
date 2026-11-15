-- Actor KPI credits + employee touch summary for list/detail.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "incentiveEventCredits" JSONB;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "employeeTouches" JSONB;
