-- Saved daily order totals. A trigger keeps them in step with every order write
-- so the dashboard can sum these rows instead of scanning the order table.

CREATE TABLE "OrderDailyStat" (
  "organizationId" TEXT NOT NULL,
  "day" DATE NOT NULL,
  "websiteStoreId" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT '',
  "courierProvider" TEXT NOT NULL DEFAULT '',
  "courierStatusSlug" TEXT NOT NULL DEFAULT '',
  "paymentStatus" TEXT NOT NULL DEFAULT '',
  "district" TEXT NOT NULL DEFAULT '',
  "assignedUserId" TEXT NOT NULL DEFAULT '',
  "assignedAgentName" TEXT NOT NULL DEFAULT '',
  "orderCount" INTEGER NOT NULL,
  "amountSum" DOUBLE PRECISION NOT NULL,
  "submittedCount" INTEGER NOT NULL,
  CONSTRAINT "OrderDailyStat_pkey" PRIMARY KEY (
    "organizationId",
    "day",
    "websiteStoreId",
    "status",
    "source",
    "courierProvider",
    "courierStatusSlug",
    "paymentStatus",
    "district",
    "assignedUserId",
    "assignedAgentName"
  )
);

CREATE INDEX "OrderDailyStat_organizationId_day_idx" ON "OrderDailyStat" ("organizationId", "day");
CREATE INDEX "OrderDailyStat_organizationId_status_idx" ON "OrderDailyStat" ("organizationId", "status");
CREATE INDEX "Order_organizationId_deletedAt_createdAt_idx" ON "Order" ("organizationId", "deletedAt", "createdAt");

CREATE OR REPLACE FUNCTION laam_apply_order_daily_stat(
  p_sign integer,
  p_org text,
  p_created timestamptz,
  p_deleted timestamptz,
  p_store text,
  p_status text,
  p_source text,
  p_courier text,
  p_courier_slug text,
  p_payment text,
  p_district text,
  p_agent_id text,
  p_agent_name text,
  p_amount double precision,
  p_submitted integer
) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_day date;
  v_store text;
  v_source text;
  v_courier text;
  v_courier_slug text;
  v_payment text;
  v_district text;
  v_agent_id text;
  v_agent_name text;
BEGIN
  IF p_deleted IS NOT NULL OR p_org IS NULL OR p_created IS NULL OR p_status IS NULL THEN
    RETURN;
  END IF;

  v_day := (p_created AT TIME ZONE 'Asia/Dhaka')::date;
  v_store := COALESCE(p_store, '');
  v_source := COALESCE(p_source, '');
  v_courier := COALESCE(p_courier, '');
  v_courier_slug := COALESCE(p_courier_slug, '');
  v_payment := COALESCE(p_payment, '');
  v_district := COALESCE(p_district, '');
  v_agent_id := COALESCE(p_agent_id, '');
  v_agent_name := COALESCE(p_agent_name, '');

  INSERT INTO "OrderDailyStat" (
    "organizationId", "day", "websiteStoreId", "status", "source",
    "courierProvider", "courierStatusSlug", "paymentStatus", "district",
    "assignedUserId", "assignedAgentName",
    "orderCount", "amountSum", "submittedCount"
  ) VALUES (
    p_org, v_day, v_store, p_status, v_source,
    v_courier, v_courier_slug, v_payment, v_district,
    v_agent_id, v_agent_name,
    p_sign,
    COALESCE(p_amount, 0) * p_sign,
    p_sign * COALESCE(p_submitted, 0)
  )
  ON CONFLICT ON CONSTRAINT "OrderDailyStat_pkey"
  DO UPDATE SET
    "orderCount" = "OrderDailyStat"."orderCount" + EXCLUDED."orderCount",
    "amountSum" = "OrderDailyStat"."amountSum" + EXCLUDED."amountSum",
    "submittedCount" = "OrderDailyStat"."submittedCount" + EXCLUDED."submittedCount";

  DELETE FROM "OrderDailyStat"
  WHERE "organizationId" = p_org
    AND "day" = v_day
    AND "websiteStoreId" = v_store
    AND "status" = p_status
    AND "source" = v_source
    AND "courierProvider" = v_courier
    AND "courierStatusSlug" = v_courier_slug
    AND "paymentStatus" = v_payment
    AND "district" = v_district
    AND "assignedUserId" = v_agent_id
    AND "assignedAgentName" = v_agent_name
    AND "orderCount" <= 0;
END;
$$;

CREATE OR REPLACE FUNCTION laam_order_daily_stat_trg()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_old_submitted integer;
  v_new_submitted integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."organizationId" IS NOT DISTINCT FROM NEW."organizationId"
      AND OLD."createdAt" IS NOT DISTINCT FROM NEW."createdAt"
      AND OLD."deletedAt" IS NOT DISTINCT FROM NEW."deletedAt"
      AND OLD."websiteStoreId" IS NOT DISTINCT FROM NEW."websiteStoreId"
      AND OLD."status" IS NOT DISTINCT FROM NEW."status"
      AND OLD."source" IS NOT DISTINCT FROM NEW."source"
      AND OLD."courierProvider" IS NOT DISTINCT FROM NEW."courierProvider"
      AND OLD."courierStatusSlug" IS NOT DISTINCT FROM NEW."courierStatusSlug"
      AND OLD."paymentStatus" IS NOT DISTINCT FROM NEW."paymentStatus"
      AND OLD."district" IS NOT DISTINCT FROM NEW."district"
      AND OLD."assignedUserId" IS NOT DISTINCT FROM NEW."assignedUserId"
      AND OLD."assignedAgentName" IS NOT DISTINCT FROM NEW."assignedAgentName"
      AND OLD."amount" IS NOT DISTINCT FROM NEW."amount"
      AND OLD."courierConsignmentId" IS NOT DISTINCT FROM NEW."courierConsignmentId"
    THEN
      RETURN NEW;
    END IF;
    v_old_submitted := CASE
      WHEN OLD."courierConsignmentId" IS NOT NULL AND btrim(OLD."courierConsignmentId") <> '' THEN 1
      ELSE 0
    END;
    PERFORM laam_apply_order_daily_stat(
      -1, OLD."organizationId", OLD."createdAt", OLD."deletedAt",
      OLD."websiteStoreId", OLD."status", OLD."source", OLD."courierProvider",
      OLD."courierStatusSlug", OLD."paymentStatus", OLD."district",
      OLD."assignedUserId", OLD."assignedAgentName", OLD."amount", v_old_submitted
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_old_submitted := CASE
      WHEN OLD."courierConsignmentId" IS NOT NULL AND btrim(OLD."courierConsignmentId") <> '' THEN 1
      ELSE 0
    END;
    PERFORM laam_apply_order_daily_stat(
      -1, OLD."organizationId", OLD."createdAt", OLD."deletedAt",
      OLD."websiteStoreId", OLD."status", OLD."source", OLD."courierProvider",
      OLD."courierStatusSlug", OLD."paymentStatus", OLD."district",
      OLD."assignedUserId", OLD."assignedAgentName", OLD."amount", v_old_submitted
    );
    RETURN OLD;
  END IF;

  v_new_submitted := CASE
    WHEN NEW."courierConsignmentId" IS NOT NULL AND btrim(NEW."courierConsignmentId") <> '' THEN 1
    ELSE 0
  END;
  PERFORM laam_apply_order_daily_stat(
    1, NEW."organizationId", NEW."createdAt", NEW."deletedAt",
    NEW."websiteStoreId", NEW."status", NEW."source", NEW."courierProvider",
    NEW."courierStatusSlug", NEW."paymentStatus", NEW."district",
    NEW."assignedUserId", NEW."assignedAgentName", NEW."amount", v_new_submitted
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER order_daily_stat
AFTER INSERT OR UPDATE OR DELETE ON "Order"
FOR EACH ROW
EXECUTE FUNCTION laam_order_daily_stat_trg();

LOCK TABLE "Order" IN SHARE MODE;

INSERT INTO "OrderDailyStat" (
  "organizationId", "day", "websiteStoreId", "status", "source",
  "courierProvider", "courierStatusSlug", "paymentStatus", "district",
  "assignedUserId", "assignedAgentName",
  "orderCount", "amountSum", "submittedCount"
)
SELECT
  "organizationId",
  ("createdAt" AT TIME ZONE 'Asia/Dhaka')::date,
  COALESCE("websiteStoreId", ''),
  "status",
  COALESCE("source", ''),
  COALESCE("courierProvider", ''),
  COALESCE("courierStatusSlug", ''),
  COALESCE("paymentStatus", ''),
  COALESCE("district", ''),
  COALESCE("assignedUserId", ''),
  COALESCE("assignedAgentName", ''),
  COUNT(*)::integer,
  COALESCE(SUM("amount"), 0),
  COUNT(*) FILTER (
    WHERE "courierConsignmentId" IS NOT NULL AND btrim("courierConsignmentId") <> ''
  )::integer
FROM "Order"
WHERE "deletedAt" IS NULL
GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11;
