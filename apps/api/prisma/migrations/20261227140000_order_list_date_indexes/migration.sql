-- Customer order-date filters look up orders by shop and date.
CREATE INDEX IF NOT EXISTS "Order_organizationId_orderDate_idx" ON "Order"("organizationId", "orderDate");
CREATE INDEX IF NOT EXISTS "Order_organizationId_customerId_createdAt_idx" ON "Order"("organizationId", "customerId", "createdAt");
